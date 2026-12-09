import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { placed as box } from "./testing/offline-tabs.js"

const id = doom.nodeId
const deckNode = id("s:1")
const row = id("s:2")
const slide = id("s:3")
const title = id("s:4")
const day = 86_400_000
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
    { node: title, prop: "type", value: "shape" },
    { node: title, prop: "parent", value: at(slide) },
    { node: title, prop: "box", value: box(0) },
  ],
}

async function tab(remote: ReturnType<typeof memoryDoomRemote>, clock: { time: number }) {
  let next = 0
  const opened = await createDoomDeck(remote, "aged", {
    once: () => `tab-${(next += 1)}`,
    client: "tab",
    storage: memoryStorage(),
    pause: () => Promise.resolve(),
    now: () => clock.time,
  })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  return opened.deck
}

const xOf = (view: doom.Doom) => (view.nodes.get(title) as { box?: { x: number } }).box?.x

describe("undo reaches back 7 days", () => {
  it("undoes a person's step made 6 days ago and drops one made 8 days ago", async () => {
    const clock = { time: 0 }
    const deck = await tab(memoryDoomRemote(start), clock)
    deck.push([{ node: title, prop: "box", value: box(10) }])
    clock.time = 2 * day
    deck.push([{ node: title, prop: "box", value: box(20) }])
    expect((await deck.sync()).ok).toBe(true)

    clock.time = 8 * day
    expect(deck.undo().ok).toBe(true)
    expect(xOf(deck.view())).toBe(10)
    expect(deck.undo()).toEqual({ ok: false, reason: "nothing" })
    expect(xOf(deck.view())).toBe(10)
    expect(deck.redo().ok).toBe(true)
    expect(xOf(deck.view())).toBe(20)
  })

  it("refuses a run the tab saw 8 days ago when the server says it is too old, without touching the deck", async () => {
    const remote = memoryDoomRemote(start)
    const clock = { time: 0 }
    const deck = await tab({ ...remote, run: async () => ({ ok: false, refusal: "expired" }) }, clock)
    await remote.edit({
      deck: "aged",
      edit: {
        once: "a1",
        author: { kind: "agent", id: "aira", run: "run-1" },
        phase: "start",
        writes: [{ node: title, prop: "box", value: box(30) }],
      },
    })
    await deck.catchUp()
    clock.time = 8 * day

    expect(await deck.undoRun("run-1")).toEqual({ ok: false, reason: "expired" })
    expect(xOf(deck.view())).toBe(30)
    expect(deck.pending()).toEqual([])
  })

  it("asks the server about a run a reopened tab caught up from its kept copy, whose age it cannot know", async () => {
    const remote = memoryDoomRemote(start)
    const storage = memoryStorage()
    const clock = { time: 0 }
    const asked: string[] = []
    const opened = await createDoomDeck(remote, "aged", { client: "first", storage, now: () => clock.time })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    await remote.edit({
      deck: "aged",
      edit: {
        once: "a1",
        author: { kind: "agent", id: "aira", run: "run-1" },
        phase: "start",
        writes: [{ node: title, prop: "box", value: box(30) }],
      },
    })
    clock.time = 8 * day
    const reopened = await openDoomDeck(
      {
        ...remote,
        run: async ({ run }) => {
          asked.push(run)
          return { ok: false, refusal: "expired" }
        },
      },
      "aged",
      { client: "again", storage, pause: () => Promise.resolve(), now: () => clock.time },
    )
    if (!reopened.ok) throw new Error(JSON.stringify(reopened))
    await reopened.deck.catchUp()
    expect(xOf(reopened.deck.view())).toBe(30)

    expect(await reopened.deck.undoRun("run-1")).toEqual({ ok: false, reason: "expired" })
    expect(asked).toEqual(["run-1"])
    expect(xOf(reopened.deck.view())).toBe(30)
    expect(reopened.deck.pending()).toEqual([])
  })
})
