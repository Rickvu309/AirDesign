import { feedbackRoute } from "@airdesign/catalog"
import { expect, it, vi } from "vitest"
import { sendFeedback } from "./send-feedback"

it.each([
  [
    { page: "home", text: "  A note  " },
    { page: "home", text: "A note" },
  ],
  [
    { page: "editor", deck: "deck-1", text: "Two\nlines" },
    { page: "editor", deck: "deck-1", text: "Two\nlines" },
  ],
] as const)("sends feedback with the page and its open deck when present", async (draft, body) => {
  const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ok: true }))
  expect(await sendFeedback(draft, send)).toEqual({ kind: "sent" })
  expect(send).toHaveBeenCalledExactlyOnceWith(feedbackRoute.path, {
    method: feedbackRoute.method,
    headers: { "content-type": "application/json" },
    body: expect.any(String),
  })
  expect(JSON.parse(String(send.mock.calls[0]?.[1]?.body))).toEqual(body)
})

it("returns the server's reset time for a daily-limit refusal", async () => {
  const retryAt = "2026-12-03T15:45:00.000Z"
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ ok: false, refusal: "limit", retryAt }, { status: 429 }))
  expect(await sendFeedback({ page: "home", text: "A note" }, send)).toEqual({
    kind: "limit",
    retryAt: new Date(retryAt),
  })
})

it.each([
  () => Response.json({ ok: false, refusal: "field" }, { status: 400 }),
  () => Response.json({ ok: false, refusal: "session" }, { status: 401 }),
  () => Response.json({ ok: false, refusal: "limit" }, { status: 429 }),
  () => Response.json({ ok: false, refusal: "limit", retryAt: "unavailable" }, { status: 429 }),
  () => Response.json({ ok: true }, { status: 503 }),
  () => new Response("Unavailable"),
])("treats other refusals and unreadable responses as failures", async (response) => {
  const send = vi.fn<typeof fetch>().mockResolvedValue(response())
  expect(await sendFeedback({ page: "home", text: "A note" }, send)).toEqual({ kind: "failed" })
})

it("handles an offline request and skips a blank report", async () => {
  const send = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline"))
  expect(await sendFeedback({ page: "home", text: "\n " }, send)).toEqual({ kind: "failed" })
  expect(send).not.toHaveBeenCalled()
  expect(await sendFeedback({ page: "home", text: "A note" }, send)).toEqual({ kind: "failed" })
})
