import * as doom from "@airdesign/doom"
import { orderKeyBetween } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { openDoomDeck } from "./doom-deck.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const id = doom.nodeId
const deckNode = id("s:1")
const row = id("s:2")
const slide = id("s:3")
const kept = id("s:4")
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const box = (x: number) => ({ x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })
const person = { kind: "person", id: "old" } as const

const start: doom.Edit = {
  once: "start",
  author: person,
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: kept, prop: "type", value: "shape" },
    { node: kept, prop: "parent", value: at(slide) },
    { node: kept, prop: "box", value: box(0) },
  ],
}

const layer = (round: number, at: number) => id(`old:${String(round * 1000 + at + 1)}`)

async function churned(remote: DoomRemote, rounds: number, layers: number) {
  for (let round = 0; round < rounds; round += 1) {
    const made = Array.from({ length: layers }, (_, at) => layer(round, at))
    const add = await remote.edit({
      deck: "churn",
      edit: {
        once: `add-${String(round)}`,
        author: person,
        writes: made.flatMap((node): doom.Write[] => [
          { node, prop: "type", value: "shape" },
          { node, prop: "parent", value: at(slide) },
          { node, prop: "box", value: box(round) },
        ]),
      },
    })
    expect(add.ok).toBe(true)
    const drop = await remote.edit({
      deck: "churn",
      edit: {
        once: `drop-${String(round)}`,
        author: person,
        writes: made.map((node): doom.Write => ({ node, prop: "parent", value: null })),
      },
    })
    expect(drop.ok).toBe(true)
  }
}

async function churnedDeck(rounds = 40, layers = 30) {
  const remote = memoryDoomRemote(start)
  expect((await remote.create({ deck: "churn" })).ok).toBe(true)
  await churned(remote, rounds, layers)
  return remote
}

function tripping(remote: DoomRemote) {
  const trip = { cursor: false, offline: false, opened: [] as Parameters<DoomRemote["open"]>[0][] }
  const door: DoomRemote = {
    ...remote,
    async open(body) {
      trip.opened.push(body)
      return remote.open(body)
    },
    async edit(body) {
      if (trip.offline) throw new TypeError("offline")
      return remote.edit(body)
    },
    async since(body, signal) {
      if (trip.offline) throw new TypeError("offline")
      if (!trip.cursor) return remote.since(body, signal)
      trip.cursor = false
      return { ok: false, refusal: "cursor" }
    },
  }
  return { door, trip }
}

async function opened(remote: DoomRemote, storage = memoryStorage(), tab = "tab") {
  let next = 0
  const result = await openDoomDeck(remote, "churn", {
    client: tab,
    once: () => `${tab}-${String((next += 1))}`,
    storage,
    pause: () => Promise.resolve(),
  })
  if (!result.ok) throw new Error(JSON.stringify(result))
  return result.deck
}

const live = (view: doom.Doom) => [...view.nodes.values()].filter(doom.isLive).length
const onSlide = (view: doom.Doom) => view.children.get(slide) ?? []

describe("a deck with many deleted layers", () => {
  it("opens with its live layers only, while the stored deck keeps every deleted one", async () => {
    const remote = await churnedDeck()
    const everything = await remote.open({ deck: "churn" })
    if (!everything.ok) throw new Error(JSON.stringify(everything))
    expect(everything.fold.nodes.size).toBe(1_204)

    const deck = await opened(remote)

    expect(deck.server().nodes.size).toBe(4)
    expect(live(deck.server())).toBe(4)
  })

  it("undoes the tab's own delete after a resync", async () => {
    const { door, trip } = tripping(await churnedDeck(3, 5))
    const deck = await opened(door)
    expect(deck.push([{ node: kept, prop: "parent", value: null }]).ok).toBe(true)
    expect(await deck.sync()).toEqual({ ok: true })

    trip.cursor = true
    expect(await deck.catchUp()).toEqual({ ok: true })
    expect(trip.opened.at(-1)?.held).toEqual([kept])
    expect(deck.server().nodes.has(kept)).toBe(true)

    expect(deck.undo()).toMatchObject({ ok: true })
    expect(await deck.sync()).toEqual({ ok: true })
    expect(onSlide(deck.server())).toEqual([kept])
  })

  it("lands a queued undo of a delete after the tab reloads", async () => {
    const { door, trip } = tripping(await churnedDeck(3, 5))
    const storage = memoryStorage()
    const deck = await opened(door, storage)
    expect(deck.push([{ node: kept, prop: "parent", value: null }]).ok).toBe(true)
    expect(await deck.sync()).toEqual({ ok: true })
    trip.offline = true
    const undone = deck.undo()
    if (!undone.ok) throw new Error(JSON.stringify(undone))
    await undone.saved
    trip.offline = false

    const saved = storage.saved()
    const reloaded = memoryStorage()
    await reloaded.write({ queue: saved?.queue ?? [] })
    const back = await opened(door, reloaded, "back")
    expect(trip.opened.at(-1)?.held).toContain(kept)
    expect(back.pending()).toHaveLength(1)
    expect(await back.sync()).toEqual({ ok: true })
    expect(onSlide(back.server())).toEqual([kept])
  })

  it("undoes an agent's run that deleted a layer before the tab opened", async () => {
    const remote = await churnedDeck(3, 5)
    const run = (once: string, writes: readonly doom.Write[], phase?: "start" | "stop") =>
      remote.edit({
        deck: "churn",
        edit: { once, author: { kind: "agent", id: "aira", run: "run-1" }, writes, ...(phase ? { phase } : {}) },
      })
    expect((await run("a1", [{ node: kept, prop: "box", value: box(40) }], "start")).ok).toBe(true)
    expect((await run("a2", [{ node: kept, prop: "parent", value: null }])).ok).toBe(true)
    expect((await run("a3", [], "stop")).ok).toBe(true)

    const deck = await opened(remote)
    expect(deck.server().nodes.has(kept)).toBe(false)

    const turned = await deck.undoRun("run-1")

    expect(turned.ok).toBe(true)
    expect(await deck.sync()).toEqual({ ok: true })
    expect(onSlide(deck.server())).toEqual([kept])
    expect((deck.server().nodes.get(kept) as { box?: { x: number } }).box?.x).toBe(0)
  })
})
