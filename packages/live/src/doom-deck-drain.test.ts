import * as doom from "@airdesign/doom"
import { orderKeyBetween } from "@airdesign/doom"
import { describe, expect, it, vi } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const applies = vi.hoisted(() => ({ count: 0 }))

vi.mock("@airdesign/doom", async () => {
  const actual = await vi.importActual<typeof import("@airdesign/doom")>("@airdesign/doom")
  return {
    ...actual,
    applyEdit: (...args: Parameters<typeof actual.applyEdit>) => {
      applies.count += 1
      return actual.applyEdit(...args)
    },
  }
})

const id = doom.nodeId
const deckNode = id("s:1")
const row = id("s:2")
const slide = id("s:3")
const card = id("s:4")
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const box = (x: number) => ({ x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })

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
    { node: card, prop: "box", value: box(0) },
  ],
}

function switchable(remote: DoomRemote) {
  const state = { offline: false }
  const reached = <T>(call: () => Promise<T>) => (state.offline ? Promise.reject(new TypeError("offline")) : call())
  const door: DoomRemote = {
    ...remote,
    since: (body, signal) => reached(() => remote.since(body, signal)),
    edit: (body) => reached(() => remote.edit(body)),
  }
  return { state, door }
}

async function opened(remote: DoomRemote, deck: string, client: string, how: typeof openDoomDeck) {
  let next = 0
  const answer = await how(remote, deck, {
    once: () => `${client}-${(next += 1)}`,
    client,
    storage: memoryStorage(),
  })
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  return answer.deck
}

async function shared(deck: string) {
  const memory = memoryDoomRemote(start)
  const { state, door } = switchable(memory)
  const first = await opened(door, deck, "a", createDoomDeck)
  const second = await opened(memory, deck, "b", openDoomDeck)
  return { state, first, second }
}

const nudge = (x: number): doom.Write => ({ node: card, prop: "box", value: box(x) })

describe("draining a long queue", () => {
  it("applies each landed edit once and never replays the rest of the queue", async () => {
    const { state, first } = await shared("drainapplies")
    first.subscribe(() => first.view())
    state.offline = true
    const queued = 40
    for (let x = 1; x <= queued; x += 1) expect(first.push([nudge(x)]).ok).toBe(true)
    expect(first.pending()).toHaveLength(queued)
    state.offline = false
    applies.count = 0
    expect(await first.sync()).toEqual({ ok: true })
    expect(first.pending()).toEqual([])
    expect(first.view().nodes.get(card)).toEqual(first.server().nodes.get(card))
    expect(applies.count).toBeLessThanOrEqual(queued * 2)
  })

  it("replays the queue on the server's fold when another person's edit landed before it", async () => {
    const { state, first, second } = await shared("drainforeign")
    first.subscribe(() => first.view())
    state.offline = true
    for (let x = 1; x <= 3; x += 1) expect(first.push([nudge(x)]).ok).toBe(true)
    expect(second.push([{ node: card, prop: "name", value: "from b" }]).ok).toBe(true)
    expect(await second.sync()).toEqual({ ok: true })
    state.offline = false
    expect(await first.sync()).toEqual({ ok: true })
    expect(first.pending()).toEqual([])
    expect(first.view().nodes.get(card)).toEqual(first.server().nodes.get(card))
    expect(first.view().nodes.get(card)).toMatchObject({ name: "from b", box: box(3) })
  })
})

describe("an acknowledged save", () => {
  it("keeps the view the editor already painted", async () => {
    const { first } = await shared("acknowledged")
    expect(first.push([nudge(10)]).ok).toBe(true)
    const painted = first.view()
    expect(await first.sync()).toEqual({ ok: true })
    expect(first.pending()).toEqual([])
    expect(first.server()).not.toBe(painted)
    expect(first.view()).toBe(painted)
  })
})
