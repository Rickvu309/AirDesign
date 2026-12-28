import * as doom from "@airdesign/doom"
import { orderKeyBetween } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import * as tabs from "./testing/offline-tabs.js"
import { placed as box } from "./testing/offline-tabs.js"

const id = doom.nodeId
const [deckNode, row, slide, title, made] = [id("s:1"), id("s:2"), id("s:3"), id("s:4"), id("agent:1")]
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
    { node: title, prop: "name", value: "Start" },
  ],
}

type Node = { readonly box?: { readonly x: number }; readonly name?: string }

async function opened() {
  let next = 0
  const remote = memoryDoomRemote(start)
  const storage = memoryStorage()
  const join = async (how: typeof createDoomDeck | typeof openDoomDeck) => {
    const made = await how(remote, "run", {
      once: () => `tab-${(next += 1)}`,
      client: "tab",
      storage,
      pause: () => Promise.resolve(),
    })
    if (!made.ok) throw new Error(made.refusal)
    return made.deck
  }
  let deck = await join(createDoomDeck)
  const lands = async (run: string, ...writes: readonly doom.Write[]) => {
    const author: doom.Author = { kind: "agent", id: "aira", run }
    for (const edit of [
      { once: `${run}-1`, author, phase: "start", writes },
      { once: `${run}-2`, author, phase: "stop", writes: [] },
    ] as const)
      expect((await remote.edit({ deck: "run", edit })).ok).toBe(true)
  }
  const runs = async (run: string, ...writes: readonly doom.Write[]) => {
    await lands(run, ...writes)
    await deck.catchUp()
  }
  const reload = async () => {
    deck = await join(openDoomDeck)
  }
  const undoRun = (run: string) => deck.undoRun(run)
  const synced = async () => expect((await deck.sync()).ok).toBe(true)
  const hand = async (...writes: readonly doom.Write[]) => {
    expect(deck.push(writes).ok).toBe(true)
    await synced()
  }
  const undo = async () => {
    expect(deck.undo().ok).toBe(true)
    await synced()
  }
  const redo = async () => {
    expect(deck.redo().ok).toBe(true)
    await synced()
  }
  const shown = (node = title) => {
    const { box: place, name } = deck.view().nodes.get(node) as Node
    return [place?.x, name]
  }
  return {
    view: () => deck.view(),
    push: (write: doom.Write) => deck.push([write]),
    lands,
    runs,
    reload,
    undoRun,
    hand,
    undo,
    redo,
    shown,
  }
}

const move = (x: number, node = title): doom.Write => ({ node, prop: "box", value: box(x) })
const name = (value: string): doom.Write => ({ node: title, prop: "name", value })

describe("Undo on an agent's run after the person pressed Undo or Redo themselves", () => {
  it("keeps the person's change that they took back and brought back", async () => {
    const { undoRun, runs, hand, undo, redo, shown } = await opened()
    await runs("run-1", move(10), name("Aira"))
    await hand(move(70))
    await undo()
    await redo()
    const undone = await undoRun("run-1")
    expect(undone).toMatchObject({ ok: true, later: [title] })
    expect(shown()).toEqual([70, "Start"])
  })

  it("keeps the first of two changes when the person took back only the second", async () => {
    const { undoRun, runs, hand, undo, shown } = await opened()
    await runs("run-1", move(10), name("Aira"))
    await hand(move(70))
    await hand(move(90))
    await undo()
    await undoRun("run-1")
    expect(shown()).toEqual([70, "Start"])
  })

  it("keeps the person's change that Undo on a later run brought back", async () => {
    const { undoRun, runs, hand, shown } = await opened()
    await runs("run-1", move(10), name("Aira"))
    await hand(move(70))
    await runs("run-2", move(80))
    expect((await undoRun("run-2")).ok).toBe(true)
    expect(shown()).toEqual([70, "Aira"])
    await undoRun("run-1")
    expect(shown()).toEqual([70, "Start"])
  })

  it("tells the run's value from the person's within one undone change", async () => {
    const { undoRun, runs, hand, undo, shown } = await opened()
    await runs("run-1", move(10), name("Aira"))
    await hand(move(70))
    await hand(move(90), name("Mine"))
    await undo()
    expect(shown()).toEqual([70, "Aira"])
    await undoRun("run-1")
    expect(shown()).toEqual([70, "Start"])
  })

  it("keeps a layer the run made when the person's change of it came back", async () => {
    const { undoRun, runs, hand, undo, redo, shown, view } = await opened()
    await runs(
      "run-1",
      { node: made, prop: "type", value: "shape" },
      { node: made, prop: "parent", value: at(slide) },
      move(10, made),
    )
    await hand(move(70, made))
    await undo()
    await redo()
    await undoRun("run-1")
    expect(doom.isLive(view().nodes.get(made))).toBe(true)
    expect(shown(made)[0]).toBe(70)
  })

  it("keeps a frame the run made while it holds a layer the person put there again", async () => {
    const { undoRun, runs, hand, undo, redo, view } = await opened()
    await runs(
      "run-1",
      { node: made, prop: "type", value: "frame" },
      { node: made, prop: "parent", value: at(slide) },
      move(10, made),
    )
    await hand({ node: title, prop: "parent", value: at(made) })
    await undo()
    await redo()
    await undoRun("run-1")
    expect(doom.parentOf(view().nodes.get(title))?.id).toBe(made)
    expect(doom.isLive(view().nodes.get(made))).toBe(true)
  })

  it("takes the run's change back when the person's own Undo left it standing", async () => {
    const { undoRun, runs, hand, undo, redo, shown } = await opened()
    await runs("run-1", move(10), name("Aira"))
    await hand(move(70))
    await undo()
    await redo()
    await undo()
    await undoRun("run-1")
    expect(shown()).toEqual([0, "Start"])
  })

  it("takes the run back again after Undo and the person's Redo of it, with the layer it made", async () => {
    const { undoRun, runs, redo, shown, view } = await opened()
    await runs(
      "run-1",
      move(10),
      { node: made, prop: "type", value: "shape" },
      { node: made, prop: "parent", value: at(slide) },
    )
    await undoRun("run-1")
    await redo()
    expect(shown()[0]).toBe(10)
    expect((await undoRun("run-1")).ok).toBe(true)
    expect(shown()[0]).toBe(0)
    expect(doom.isLive(view().nodes.get(made))).toBe(false)
  })

  it("takes the run back when a person changed the layer and undid that before hearing of the run", async () => {
    const { undoRun, lands, hand, push, undo, shown } = await opened()
    await hand(move(5))
    await lands("run-1", move(10))
    expect(push(move(70)).ok).toBe(true)
    await undo()
    expect(shown()[0]).toBe(10)
    await undoRun("run-1")
    expect(shown()[0]).toBe(5)
  })

  it("takes the run back after a reload between two of the person's own Undos", async () => {
    const { undoRun, runs, reload, hand, undo, shown } = await opened()
    await runs("run-1", move(10))
    await hand(move(70))
    await undo()
    await reload()
    await hand(move(90))
    await undo()
    await undoRun("run-1")
    expect(shown()[0]).toBe(0)
  })

  it("keeps the file's name with the title the person typed, took back and brought back", async () => {
    const { mine, remote } = await tabs.tabs(tabs.titled)
    const over = (node: doom.NodeId, prop: doom.WriteKey) => ({
      node,
      prop,
      base: mine.view().revs.get(node)!.get(prop)!,
    })
    const edit: doom.Edit = {
      once: "r-1",
      author: { kind: "agent", id: "aira", run: "run-1" },
      phase: "start",
      writes: [
        { ...over(tabs.title, "text"), value: tabs.words("Aira") },
        { ...over(tabs.deckNode, "name"), value: "Aira" },
      ],
    }
    expect((await remote.edit({ deck: "replay", edit })).ok).toBe(true)
    await mine.catchUp()
    expect(mine.push([{ node: tabs.title, prop: "text", value: tabs.words("Mine") }]).ok).toBe(true)
    for (const key of ["undo", "redo"] as const) {
      await mine.sync()
      expect(mine[key]().ok).toBe(true)
    }
    await mine.sync()
    await mine.undoRun("run-1")
    const [title, deck] = [tabs.title, tabs.deckNode].map((node) => mine.view().nodes.get(node))
    expect([doom.propOf(title, "text")?.chars, doom.propOf(deck, "name")]).toEqual(["Mine", "Mine"])
  })
})
