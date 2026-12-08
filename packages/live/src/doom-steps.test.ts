import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { type DoomRemote, memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { placed } from "./testing/offline-tabs.js"

const id = doom.nodeId
const [deckNode, row, slide, card, title, outer, side, group, inner, made, other] = [
  id("g:1"),
  id("g:2"),
  id("g:3"),
  id("g:5"),
  id("g:4"),
  id("g:6"),
  id("g:7"),
  id("g:8"),
  id("g:9"),
  id("b:90"),
  id("b:91"),
] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const after = (parent: doom.NodeId, key: doom.OrderKey) => ({ id: parent, at: orderKeyBetween(key, null) })

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: card, prop: "type", value: "shape" },
    { node: card, prop: "parent", value: at(slide) },
    { node: card, prop: "box", value: placed(0) },
    { node: title, prop: "type", value: "shape" },
    { node: title, prop: "parent", value: at(slide) },
    { node: title, prop: "box", value: placed(0) },
    { node: outer, prop: "type", value: "frame" },
    { node: outer, prop: "parent", value: at(slide) },
    { node: side, prop: "type", value: "frame" },
    { node: side, prop: "parent", value: at(slide) },
    { node: group, prop: "type", value: "frame" },
    { node: group, prop: "parent", value: at(outer) },
    { node: inner, prop: "type", value: "frame" },
    { node: inner, prop: "parent", value: at(group) },
  ],
}

const makeIn = (frame: doom.NodeId): doom.Write[] => [
  { node: made, prop: "type", value: "shape" },
  { node: made, prop: "parent", value: at(frame) },
  { node: made, prop: "box", value: placed(0) },
]

async function tabs() {
  const remote = memoryDoomRemote(start)
  const trip = { cursor: false }
  const mineRemote: DoomRemote = {
    ...remote,
    async since(body, signal) {
      if (!trip.cursor) return remote.since(body, signal)
      trip.cursor = false
      return { ok: false, refusal: "cursor" }
    },
  }
  const join = async (client: string, how: "create" | "open") => {
    let next = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(
      how === "create" ? mineRemote : remote,
      "reopened",
      { once: () => `${client}-${(next += 1)}`, client, storage: memoryStorage(), pause: () => Promise.resolve() },
    )
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const mine = await join("a", "create")
  const theirs = await join("b", "open")
  const fromTheirs = async (writes: readonly doom.Write[]) => {
    expect(await mine.sync()).toEqual({ ok: true })
    await theirs.catchUp()
    expect(theirs.push(writes).ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
    await mine.catchUp()
  }
  const deletedUnseen = async (node: doom.NodeId) => {
    await theirs.catchUp()
    expect(theirs.push([{ node, prop: "parent", value: null }]).ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
    trip.cursor = true
    expect(await mine.catchUp()).toEqual({ ok: true })
  }
  const theirUndo = async () => {
    await theirs.catchUp()
    expect(theirs.undo().ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
    await mine.catchUp()
  }
  const deleteMade = async () => {
    expect(mine.push([{ node: made, prop: "parent", value: null }]).ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
  }
  return { remote, mine, theirs, fromTheirs, deletedUnseen, theirUndo, deleteMade }
}

const xOf = (view: doom.Doom, node: doom.NodeId) => (view.nodes.get(node) as { box: { x: number } }).box.x
const parentOf = (view: doom.Doom, node: doom.NodeId) =>
  (view.nodes.get(node) as { parent?: { id: doom.NodeId; at: doom.OrderKey } | null }).parent ?? null

describe("a step that puts a layer back into a frame another tab deleted before this tab reopened the deck", () => {
  it("undoes the delete into the deleted frame, so their undo brings both back and the next undo goes on", async () => {
    const { mine, theirs, fromTheirs, deletedUnseen, theirUndo, deleteMade } = await tabs()
    expect(mine.push([{ node: card, prop: "box", value: placed(10) }]).ok).toBe(true)
    await fromTheirs(makeIn(side))
    await deleteMade()
    await deletedUnseen(side)
    expect(mine.undo()).toMatchObject({ ok: true })
    expect(await mine.sync()).toEqual({ ok: true })
    expect(mine.notices()).toEqual([])
    await theirUndo()
    for (const view of [mine.view(), theirs.view(), mine.server()])
      expect([parentOf(view, made)?.id, parentOf(view, side)?.id]).toEqual([side, slide])
    expect(mine.undo().ok).toBe(true)
    expect(xOf(mine.view(), card)).toBe(0)
  })

  it("redoes the making of a layer into the deleted frame", async () => {
    const { mine, deletedUnseen } = await tabs()
    expect(mine.push(makeIn(side)).ok).toBe(true)
    expect(mine.undo()).toMatchObject({ ok: true })
    expect(await mine.sync()).toEqual({ ok: true })
    await deletedUnseen(side)
    expect(mine.redo()).toMatchObject({ ok: true })
    expect(await mine.sync()).toEqual({ ok: true })
    expect(mine.notices()).toEqual([])
    expect([parentOf(mine.server(), made)?.id, parentOf(mine.server(), side)]).toEqual([side, null])
  })

  it("undoes the delete when the frame deleted is two levels up", async () => {
    const { mine, theirs, fromTheirs, deletedUnseen, theirUndo, deleteMade } = await tabs()
    await fromTheirs(makeIn(inner))
    await deleteMade()
    await deletedUnseen(outer)
    expect(mine.undo()).toMatchObject({ ok: true })
    expect(await mine.sync()).toEqual({ ok: true })
    await theirUndo()
    for (const view of [mine.view(), theirs.view(), mine.server()])
      expect([made, inner, outer].map((node) => parentOf(view, node)?.id)).toEqual([inner, group, slide])
  })

  it("undoes the delete when the slide it was on is deleted", async () => {
    const { mine, theirs, fromTheirs, deletedUnseen, theirUndo, deleteMade } = await tabs()
    await fromTheirs([
      { node: other, prop: "type", value: "slide" },
      { node: other, prop: "parent", value: after(row, parentOf(mine.view(), slide)!.at) },
      ...makeIn(other),
    ])
    await deleteMade()
    await deletedUnseen(other)
    expect(mine.undo()).toMatchObject({ ok: true })
    expect(await mine.sync()).toEqual({ ok: true })
    await theirUndo()
    for (const view of [mine.view(), theirs.view(), mine.server()])
      expect([parentOf(view, made)?.id, parentOf(view, other)?.id]).toEqual([other, row])
  })

  it("undoes an agent run that deleted a layer from the deleted frame, naming the layer as waiting", async () => {
    const { remote, mine, fromTheirs, deletedUnseen } = await tabs()
    await fromTheirs([{ node: title, prop: "parent", value: at(side) }])
    const author = { kind: "agent" as const, id: "aira", run: "run-1" }
    for (const edit of [
      { once: "r1", author, phase: "start" as const, writes: [{ node: title, prop: "parent" as const, value: null }] },
      { once: "r2", author, phase: "stop" as const, writes: [] },
    ])
      expect((await remote.edit({ deck: "reopened", edit })).ok).toBe(true)
    await deletedUnseen(side)
    expect(await mine.undoRun("run-1")).toMatchObject({ kept: [], left: [], waiting: [title] })
    expect(await mine.sync()).toEqual({ ok: true })
    expect(parentOf(mine.server(), title)?.id).toBe(side)
  })
})
