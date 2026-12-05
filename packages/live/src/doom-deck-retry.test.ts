import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck.js"
import { httpDoomRemote, memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

afterEach(() => vi.unstubAllGlobals())

const id = doom.nodeId
const [deckNode, row, slide, card] = [id("s:1"), id("s:2"), id("s:3"), id("s:4")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: card, prop: "type", value: "frame" },
    { node: card, prop: "parent", value: at(slide) },
  ],
}

const poisons = {
  "server error": () => new Response("busy", { status: 503 }),
  "unreadable refusal": () => new Response("<html>Forbidden</html>", { status: 403 }),
  "stale refusal": () => Response.json({ ok: false, refusal: "stale" }, { status: 409 }),
  "unknown refusal": () => Response.json({ ok: false, refusal: "quota" }, { status: 429 }),
} as const

type Poison = keyof typeof poisons

function poisoned(shared: DoomRemote, poison: Poison) {
  let sent = 0
  let healthy = false
  vi.stubGlobal("fetch", async () => poisons[poison]())
  const remote: DoomRemote = {
    ...shared,
    since: async (body, signal) => {
      const answer = await shared.since(body, signal)
      if (signal?.aborted === true) throw new DOMException("The request was aborted", "AbortError")
      return answer
    },
    edit: async (body) => {
      sent += 1
      return healthy ? shared.edit(body) : httpDoomRemote().edit(body)
    },
  }
  return {
    remote,
    sent: () => sent,
    heal: () => {
      healthy = true
    },
  }
}

const settle = async (rounds: number) => {
  for (let round = 0; round < rounds; round += 1) await new Promise((resolve) => setTimeout(resolve, 0))
}

let names = 0

async function poisonedDeck(poison: Poison) {
  names += 1
  const shared = memoryDoomRemote(start)
  const steer = poisoned(shared, poison)
  const waits: number[] = []
  const options = (client: string) => ({
    client,
    once: (() => {
      let next = 0
      return () => `${client}-${String((next += 1))}`
    })(),
    storage: memoryStorage(),
    pause: async (ms: number) => {
      waits.push(ms)
      await settle(1)
    },
  })
  const made = await createDoomDeck(steer.remote, `retry${String(names)}`, options("a"))
  const other = await openDoomDeck(shared, `retry${String(names)}`, options("b"))
  if (!made.ok || !other.ok) throw new Error("open")
  return { steer, mine: made.deck, theirs: other.deck, waits }
}

const lasting: readonly Poison[] = ["unreadable refusal", "stale refusal", "unknown refusal"]

describe("an edit AirDesign keeps failing to take", () => {
  it("is sent again only after a wait that doubles up to 30 s, says AirDesign is failing, and stops after five lasting refusals", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...(Object.keys(poisons) as Poison[])),
        fc.integer({ min: 1, max: 3 }),
        fc.integer({ min: 20, max: 80 }),
        async (poison, theirEdits, quiet) => {
          const { steer, mine, theirs, waits } = await poisonedDeck(poison)
          const stop = new AbortController()
          const following = mine.follow(stop.signal)
          try {
            await settle(5)
            mine.push([{ node: card, prop: "name", value: "Poison" }])
            await settle(quiet)
            expect(steer.sent()).toBeGreaterThan(0)
            expect(steer.sent()).toBeLessThanOrEqual(waits.length + 1)
            expect(waits).toEqual(waits.map((_, index) => Math.min(2_000 * 2 ** index, 30_000)))
            expect(mine.status()).toEqual({ kind: "failing" })
            if (lasting.includes(poison)) {
              await expect.poll(() => steer.sent()).toBe(5)
              for (let edit = 0; edit < theirEdits; edit += 1) {
                theirs.push([{ node: card, prop: "name", value: `Theirs ${String(edit)}` }])
                expect(await theirs.sync()).toEqual({ ok: true })
              }
              await expect.poll(() => mine.server().rev).toBe(theirs.server().rev)
              await settle(20)
              expect(steer.sent()).toBe(5)
              expect(mine.status()).toEqual({ kind: "failing" })
            }
            expect(mine.pending()).toHaveLength(1)
            steer.heal()
            mine.push([{ node: card, prop: "name", value: "After" }])
            await expect.poll(() => mine.status()).toEqual({ kind: "saved" })
            expect(mine.server().nodes.get(card)).toMatchObject({ name: "After" })
          } finally {
            stop.abort()
            await following
          }
        },
      ),
      { numRuns: 6 },
    )
  })
})
