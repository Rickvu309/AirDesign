import { afterEach, describe, expect, it, vi } from "vitest"
import { FailedAnswer, httpDoomRemote } from "./doom-remote.js"

afterEach(() => vi.unstubAllGlobals())

const edit = { once: "o", author: { kind: "person", id: "me" }, writes: [] } as const

const bodies = {
  known: () => JSON.stringify({ ok: false, refusal: "owner" }),
  edit: () => JSON.stringify({ ok: false, refusal: "edit", refused: "stale" }),
  unknown: () => JSON.stringify({ ok: false, refusal: "quota" }),
  unknownEdit: () => JSON.stringify({ ok: false, refusal: "edit", refused: "quota" }),
  null: () => "null",
  list: () => "[]",
  html: () => "<html>Forbidden</html>",
  empty: () => "",
} as const

describe("an edit answer", () => {
  it("is read the same way for every status class and body", async () => {
    for (const status of [200, 400, 401, 403, 409, 429, 500, 502, 503])
      for (const [name, body] of Object.entries(bodies)) {
        vi.stubGlobal("fetch", async () => new Response(body(), { status }))
        const read = httpDoomRemote()
          .edit({ deck: "d1", edit })
          .then(
            (answer) => ({ answer }),
            (error: unknown) => ({ error }),
          )
        const got = await read
        if (status === 401) expect(got).toEqual({ answer: { ok: false, refusal: "session" } })
        else if (status >= 500 || name === "html" || name === "empty") {
          expect("error" in got && got.error instanceof FailedAnswer).toBe(true)
          expect("error" in got && (got.error as FailedAnswer).status).toBe(status)
        } else if (name === "known") expect(got).toEqual({ answer: { ok: false, refusal: "owner" } })
        else if (name === "edit") expect(got).toEqual({ answer: { ok: false, refusal: "edit", refused: "stale" } })
        else if (name === "null" || name === "list") expect(got).toEqual({ answer: { ok: false, refusal: "payload" } })
        else expect(got).toEqual({ answer: { ok: false, refusal: "server" } })
      }
  })
})
