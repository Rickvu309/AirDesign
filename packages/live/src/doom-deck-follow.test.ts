import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { describe, expect, it, vi } from "vitest"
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

function heldEdits(remote: DoomRemote) {
  let answer = () => undefined as void
  const answered = new Promise<void>((resolve) => {
    answer = resolve
  })
  const held: DoomRemote = {
    ...remote,
    edit: async (body) => {
      await answered
      return remote.edit(body)
    },
  }
  return { held, answer }
}

async function opened(remote: DoomRemote, how: typeof createDoomDeck, client: string) {
  const made = await how(remote, "follow", { client, storage: memoryStorage() })
  if (!made.ok) throw new Error(JSON.stringify(made))
  return made.deck
}

describe("following a deck", () => {
  it("takes the other tab's edits while its own edit is still on its way", async () => {
    const shared = memoryDoomRemote(start)
    const { held, answer } = heldEdits(shared)
    const mine = await opened(held, createDoomDeck, "mine")
    const other = await opened(shared, openDoomDeck, "other")
    mine.push([{ node: deckNode, prop: "name", value: "Mine" }])
    const stop = new AbortController()
    const following = mine.follow(stop.signal)
    other.push([{ node: card, prop: "name", value: "While saving" }])
    expect(await other.sync()).toEqual({ ok: true })
    await vi.waitFor(() => expect(nameOf(mine.view())).toBe("While saving"))
    expect(mine.pending()).toHaveLength(1)
    answer()
    await vi.waitFor(() => expect(mine.pending()).toEqual([]))
    stop.abort()
    await following
  })

  it.each(["session", "cursor"] as const)(
    "sends an edit that failed while following waited out a %s refusal once the wait ends, with nothing more from the person",
    async (refusal) => {
      const shared = memoryDoomRemote(start)
      let asked = 0
      let reachable = true
      const flaky: DoomRemote = {
        ...shared,
        since: async (body, signal) => {
          asked += 1
          return asked === 2 ? { ok: false, refusal } : shared.since(body, signal)
        },
        edit: async (body) => {
          if (!reachable) throw new TypeError("Failed to fetch")
          return shared.edit(body)
        },
      }
      const waits: (() => void)[] = []
      const made = await createDoomDeck(flaky, "follow", {
        client: "mine",
        storage: memoryStorage(),
        pause: () => new Promise<void>((resolve) => waits.push(resolve)),
      })
      if (!made.ok) throw new Error(JSON.stringify(made))
      const mine = made.deck
      const stop = new AbortController()
      const following = mine.follow(stop.signal)
      await vi.waitFor(() => expect(waits).toHaveLength(1))
      reachable = false
      mine.push([{ node: card, prop: "name", value: "Mine" }])
      expect(await mine.sync()).toEqual({ ok: false, reason: "offline" })
      expect(mine.status()).toEqual({ kind: "offline" })
      reachable = true
      waits[0]?.()
      await vi.waitFor(() => expect(mine.status()).toEqual({ kind: "saved" }))
      expect(mine.pending()).toEqual([])
      const stored = await shared.open({ deck: mine.deck })
      expect(stored.ok && nameOf(stored.fold)).toBe("Mine")
      stop.abort()
      for (const wake of waits) wake()
      await following
    },
  )

  it("counts every edit the server already held as caught up, even when the first answer brings only some", async () => {
    const shared = memoryDoomRemote(start)
    const other = await opened(shared, createDoomDeck, "other")
    const storage = memoryStorage()
    const early = await openDoomDeck(shared, "follow", { client: "late", storage })
    if (!early.ok) throw new Error(JSON.stringify(early))
    other.push([{ node: card, prop: "name", value: "First" }])
    other.push([{ node: card, prop: "name", value: "Second" }])
    expect(await other.sync()).toEqual({ ok: true })
    let asked = 0
    const partial: DoomRemote = {
      ...shared,
      since: async (body, signal) => {
        const answer = await shared.since(body, signal)
        asked += 1
        return asked === 1 && answer.ok ? { ...answer, edits: answer.edits.slice(0, 1) } : answer
      },
    }
    const late = await openDoomDeck(partial, "follow", { client: "late", storage })
    if (!late.ok) throw new Error(JSON.stringify(late))
    expect(late.deck.server().rev).toBeLessThan(other.server().rev)
    const stop = new AbortController()
    const following = late.deck.follow(stop.signal)
    await vi.waitFor(() => expect(nameOf(late.deck.view())).toBe("Second"))
    expect(late.deck.caught()).toBe(other.server().rev)
    stop.abort()
    await following
  })
})
