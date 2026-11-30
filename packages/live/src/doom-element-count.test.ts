import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { elementsOnDeck } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck.js"
import { type DoomRemote, memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const id = doom.nodeId
const [deckNode, row, slide, title] = [id("c:1"), id("c:2"), id("c:3"), id("c:4")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const placed = (x: number) => ({ x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })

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
    { node: title, prop: "box", value: placed(0) },
  ],
}

const holder = (round: number) => id(`f${round}:0`)

const frame = (round: number): doom.Write[] => [
  { node: holder(round), prop: "type", value: "frame" },
  { node: holder(round), prop: "parent", value: at(slide) },
  ...Array.from({ length: 300 }, (_, layer): doom.Write[] => [
    { node: id(`f${round}:${layer + 1}`), prop: "type", value: "shape" },
    { node: id(`f${round}:${layer + 1}`), prop: "parent", value: at(holder(round)) },
  ]).flat(),
]

const removed = (round: number): doom.Write[] => [{ node: holder(round), prop: "parent", value: null }]

async function tabs() {
  const remote = memoryDoomRemote(start)
  const cut = { off: false }
  const reachable =
    <A extends unknown[], R>(call: (...args: A) => Promise<R>) =>
    async (...args: A) => {
      if (cut.off) throw new TypeError("offline")
      return call(...args)
    }
  const mineRemote: DoomRemote = { ...remote, edit: reachable(remote.edit), since: reachable(remote.since) }
  const join = async (client: string, how: "create" | "open") => {
    let next = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(
      how === "create" ? mineRemote : remote,
      "counted",
      { once: () => `${client}-${(next += 1)}`, client, storage: memoryStorage(), pause: () => Promise.resolve() },
    )
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const mine = await join("a", "create")
  const theirs = await join("b", "open")
  const stored = async () => {
    const opened = await remote.open({ deck: mine.deck })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.fold as doom.Doom
  }
  return { cut, mine, theirs, stored }
}

const elements = (view: doom.Doom) => {
  expect(doom.countsOf(view).elements).toBe(elementsOnDeck(view))
  return elementsOnDeck(view)
}

describe("the count of elements on the deck", () => {
  it("leaves room for a large frame a person inserts and deletes again and again", async () => {
    const { mine, stored } = await tabs()
    for (let round = 0; round < 20; round += 1) {
      expect(mine.push(frame(round)).ok).toBe(true)
      expect(mine.push(removed(round)).ok).toBe(true)
      expect(await mine.sync()).toEqual({ ok: true })
    }
    expect(mine.push(frame(20)).ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    expect([elements(mine.view()), elements(mine.server()), elements(await stored())]).toEqual([304, 304, 304])
  })

  it("follows a delete of a large frame, its undo and its redo", async () => {
    const { mine, stored } = await tabs()
    expect(mine.push(frame(0)).ok).toBe(true)
    expect(elements(mine.view())).toBe(304)
    expect(mine.push(removed(0)).ok).toBe(true)
    expect(elements(mine.view())).toBe(3)
    expect(mine.undo().ok).toBe(true)
    expect(elements(mine.view())).toBe(304)
    expect(mine.redo().ok).toBe(true)
    expect(elements(mine.view())).toBe(3)
    expect(mine.undo().ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    expect([elements(mine.view()), elements(mine.server()), elements(await stored())]).toEqual([304, 304, 304])
  })

  it("stays right when a delete and its undo, made offline, replay over another tab's edit", async () => {
    const { cut, mine, theirs, stored } = await tabs()
    expect(mine.push(frame(0)).ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    cut.off = true
    expect(mine.push(removed(0)).ok).toBe(true)
    expect(mine.undo().ok).toBe(true)
    expect(mine.redo().ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: false, reason: "offline" })
    await theirs.catchUp()
    expect(theirs.push([{ node: title, prop: "box", value: placed(40) }]).ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
    cut.off = false
    expect(await mine.sync()).toEqual({ ok: true })
    await mine.catchUp()
    await theirs.catchUp()
    const views = [mine.view(), mine.server(), theirs.view(), await stored()]
    expect(views.map(elements)).toEqual([3, 3, 3, 3])
    expect(mine.undo().ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    expect([elements(mine.view()), elements(await stored())]).toEqual([304, 304])
  })
})
