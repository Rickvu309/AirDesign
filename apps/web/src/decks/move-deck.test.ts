import { deckRoutes } from "@airdesign/catalog"
import { afterEach, expect, it, vi } from "vitest"
import { productCopy } from "@/copy/product-copy"
import { showFailed } from "@/components/ui/page-notice"
import { moveDeck } from "./move-deck"

vi.mock("@/components/ui/page-notice", () => ({
  settle: vi.fn(),
  showStatus: () => "pending",
  showFailed: vi.fn(),
}))
const plan = { deck: "deck", name: "Plan" }
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it("moves the deck through the home route before navigating", async () => {
  const request = vi.fn(async () => Response.json({ ok: true }))
  vi.stubGlobal("fetch", request)
  const navigate = vi.fn()
  await moveDeck([plan], plan, navigate)
  expect(request).toHaveBeenCalledWith(
    deckRoutes.trash.path,
    expect.objectContaining({ body: JSON.stringify({ deck: "deck" }) }),
  )
  expect(navigate).toHaveBeenCalledOnce()
  expect(showFailed).not.toHaveBeenCalled()
})

for (const failure of ["refused", "network"]) {
  it(`stays in the editor and offers retry after a ${failure} failure`, async () => {
    vi.stubGlobal(
      "fetch",
      failure === "network"
        ? vi.fn().mockRejectedValue(new Error("offline"))
        : vi.fn(async () => Response.json({ ok: false })),
    )
    const navigate = vi.fn()
    await moveDeck([plan], plan, navigate)
    expect(navigate).not.toHaveBeenCalled()
    expect(showFailed).toHaveBeenCalledWith(
      "move-deck",
      expect.objectContaining({ title: productCopy.moveFailed, detail: "Plan" }),
      expect.any(Function),
      "pending",
    )
  })
}

it("moves a set together, and tries only the files left behind again", async () => {
  const story = { deck: "story", name: "Plan, story" }
  const asked: string[] = []
  let refuses = true
  vi.stubGlobal("fetch", async (_: string, { body }: { body: string }) => {
    const { deck } = JSON.parse(body) as { deck: string }
    asked.push(deck)
    return Response.json({ ok: !(refuses && deck === "story") })
  })
  const onMoved = vi.fn()
  const onSome = vi.fn()
  await moveDeck([plan, story], plan, onMoved, onSome)
  expect(onSome).toHaveBeenCalledOnce()
  expect(asked).toEqual(["deck", "story"])
  expect(onMoved).not.toHaveBeenCalled()
  refuses = false
  vi.mocked(showFailed).mock.lastCall?.[2]()
  await vi.waitFor(() => expect(onMoved).toHaveBeenCalledOnce())
  expect(asked).toEqual(["deck", "story", "story"])
})
