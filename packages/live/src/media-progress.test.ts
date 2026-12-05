import { deckRoutes } from "@airdesign/catalog"
import fc from "fast-check"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { installIndexedDb, installParts } from "./browser-fixtures.js"
import { deleteDatabase, flushMedia, keepMedia } from "./index.js"

const outcomes = ["sent", "held", "limit", "storage", "garbled", "put-403", "missing", "offline"] as const
type Outcome = (typeof outcomes)[number]

const dropped: ReadonlySet<Outcome> = new Set(["sent", "held", "limit", "missing"])
const counted: ReadonlySet<Outcome> = new Set(["limit", "missing"])

const signed = { ok: true, url: "https://bucket.test/put", expires: "2026-11-12T00:00:00Z", headers: {} }

beforeEach(() => {
  installIndexedDb()
})

afterEach(async () => {
  vi.unstubAllGlobals()
  await deleteDatabase()
})

function serve(outcome: (sha256: string) => Outcome) {
  const asked: string[] = []
  let putting = ""
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    if (path === deckRoutes.mediaUpload.path) {
      const { sha256 } = JSON.parse(String(init?.body)) as { readonly sha256: string }
      asked.push(sha256)
      const now = outcome(sha256)
      if (now === "offline") throw new TypeError("offline")
      if (now === "limit" || now === "storage") return Response.json({ ok: false, refusal: now })
      if (now === "garbled") return Response.json([])
      putting = sha256
      return Response.json(signed)
    }
    const now = outcome(putting)
    return new Response(null, { status: now === "put-403" ? 403 : now === "held" ? 412 : 200 })
  })
  return asked
}

let decks = 0

describe("the picture upload queue", () => {
  it("tries every picture until the network fails, drops the ones that are done or can never go, and keeps the rest", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.constantFrom(...outcomes), { minLength: 1, maxLength: 6 }), async (planned) => {
        decks += 1
        const deck = `pictures-${String(decks)}`
        const parts = installParts()
        const hashes: string[] = []
        for (const [index] of planned.entries()) hashes.push(await keepMedia(deck, new Uint8Array([index, 7, decks])))
        for (const [index, outcome] of planned.entries()) if (outcome === "missing") parts.delete(hashes[index]!)
        const plan = new Map(hashes.map((sha256, index) => [sha256, planned[index]!]))
        const asked = serve((sha256) => plan.get(sha256)!)
        const cut = planned.includes("offline") ? planned.indexOf("offline") : planned.length
        const tried = planned.slice(0, cut)
        const flushed = await flushMedia(deck)
        expect(asked).toEqual(
          hashes.slice(0, cut + (cut < planned.length ? 1 : 0)).filter((_, i) => planned[i] !== "missing"),
        )
        expect(flushed.refused).toBe(tried.filter((outcome) => counted.has(outcome)).length)
        expect(flushed.ok).toBe(planned.every((outcome) => dropped.has(outcome)))
        const left = planned.flatMap((outcome, index) => (index >= cut || !dropped.has(outcome) ? [index] : []))
        const healthy = serve(() => "sent")
        const gone = left.filter((index) => planned[index] === "missing")
        expect(await flushMedia(deck)).toEqual({ ok: true, refused: gone.length })
        expect(healthy).toEqual(left.filter((index) => !gone.includes(index)).map((index) => hashes[index]))
      }),
      { numRuns: 40 },
    )
  })
})
