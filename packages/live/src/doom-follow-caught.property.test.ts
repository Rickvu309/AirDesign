import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { expect, it, vi } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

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
    { node: card, prop: "name", value: "Card" },
  ],
}

const nameOf = (view: doom.Doom) => (view.nodes.get(card) as { name?: string }).name

it("counts as caught up every edit the server held when following began, however its answers split them", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 0, max: 3 }),
      fc.integer({ min: 1, max: 8 }),
      fc.array(fc.nat(8), { minLength: 1, maxLength: 4 }),
      fc.boolean(),
      async (seen, missed, pages, failsFirst) => {
        const shared = memoryDoomRemote(start)
        const other = await createDoomDeck(shared, "follow", { client: "other", storage: memoryStorage() })
        if (!other.ok) throw new Error(JSON.stringify(other))
        const storage = memoryStorage()
        let name = 0
        const push = async (count: number) => {
          for (let each = 0; each < count; each += 1)
            other.deck.push([{ node: card, prop: "name", value: `Name ${String((name += 1))}` }])
          expect(await other.deck.sync()).toEqual({ ok: true })
        }
        await push(seen)
        const early = await openDoomDeck(shared, "follow", { client: "late", storage })
        if (!early.ok) throw new Error(JSON.stringify(early))
        await push(missed)
        const head = other.deck.server().rev
        let asked = 0
        const paged: DoomRemote = {
          ...shared,
          since: async (body, signal) => {
            asked += 1
            if (failsFirst && asked === 1) throw new Error("offline")
            const answer = await shared.since(body, signal)
            const page = pages[asked - 1 - (failsFirst ? 1 : 0)]
            return page === undefined || !answer.ok
              ? answer
              : { ...answer, edits: answer.edits.slice(0, Math.max(1, page)) }
          },
        }
        const late = await openDoomDeck(paged, "follow", { client: "late", storage, pause: async () => {} })
        if (!late.ok) throw new Error(JSON.stringify(late))
        const stop = new AbortController()
        const following = late.deck.follow(stop.signal)
        await vi.waitFor(() => expect(nameOf(late.deck.view())).toBe(`Name ${String(name)}`))
        expect(late.deck.caught()).toBe(head)
        await push(1)
        await vi.waitFor(() => expect(late.deck.server().rev).toBe(other.deck.server().rev))
        expect(late.deck.caught()).toBe(head)
        stop.abort()
        await following
      },
    ),
    { numRuns: 40 },
  )
})
