import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { createDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { openDoomView } from "./doom-view.js"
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
  ],
}

describe("a deck view", () => {
  it("keeps the newer deck when an older copy answers a resync late", async () => {
    const shared = memoryDoomRemote(start)
    const other = await createDoomDeck(shared, "late-view", { client: "other", storage: memoryStorage() })
    if (!other.ok) throw new Error("create")
    let cursorOnce = false
    let holdOpen = false
    let asked = () => {}
    let release = () => {}
    const opening = new Promise<void>((resolve) => (asked = resolve))
    const remote: DoomRemote = {
      ...shared,
      open: async (body) => {
        const answer = await shared.open(body)
        if (holdOpen) {
          holdOpen = false
          asked()
          await new Promise<void>((resolve) => (release = resolve))
        }
        return answer
      },
      since: async (body, signal) => {
        if (cursorOnce) {
          cursorOnce = false
          return { ok: false, refusal: "cursor" }
        }
        return shared.since(body, signal)
      },
    }
    const opened = await openDoomView(remote, "late-view")
    if (!opened.ok) throw new Error("open")
    const view = opened.deck
    const revs: number[] = []
    view.subscribe(() => revs.push(view.view().rev))
    cursorOnce = true
    holdOpen = true
    const first = new AbortController()
    const firstFollow = view.follow(first.signal)
    await opening
    for (const name of ["One", "Two"]) {
      other.deck.push([{ node: card, prop: "name", value: name }])
      expect(await other.deck.sync()).toEqual({ ok: true })
    }
    const second = new AbortController()
    const secondFollow = view.follow(second.signal)
    await expect.poll(() => view.view().rev).toBe(3)
    release()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(view.view().rev).toBe(3)
    expect(revs).toEqual([...revs].sort((a, b) => a - b))
    first.abort()
    second.abort()
    await Promise.all([firstFollow, secondFollow])
  })
})
