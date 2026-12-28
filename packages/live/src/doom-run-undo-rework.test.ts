import * as doom from "@airdesign/doom"
import { placement, starts } from "@airdesign/doom/testing"
import { style } from "@airdesign/taste"
import { expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import type { DoomDeck } from "./doom-deck-types.js"
import { type DoomRemote, memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { at, card, deckNode, placed, row, slide, start, title, words } from "./testing/offline-tabs.js"

const styled: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: style("neutral")!.theme },
    { node: deckNode, prop: "size", value: { w: 1920, h: 1080 } },
  ],
}
const sized = (x: number, w: number) => ({ x, y: 0, w, h: 200, rotation: 0, flipH: false, flipV: false })
const kpi: doom.TreeNode = {
  type: "frame",
  name: "KPI",
  props: { box: sized(0, 400), origin: { block: "kpi", props: { value: "42" } } },
  children: [
    { type: "shape", name: "Value", props: { box: sized(0, 200), text: words("42") } },
    { type: "shape", name: "Label", props: { box: sized(200, 200), text: words("Revenue") } },
  ],
}
const made = doom.nodeId("agent:1")
const agent = (once: string, writes: readonly doom.Write[], phase?: "start" | "stop"): doom.Edit => ({
  once,
  author: { kind: "agent", id: "aira", run: "run-1" },
  writes,
  ...(phase === undefined ? {} : { phase }),
})

async function opened(start: doom.Edit) {
  const remote = memoryDoomRemote(start)
  const held = { sends: false, reads: false, beforeUndo: async () => {} }
  const through: DoomRemote = {
    ...remote,
    edit: async (body) => {
      if (held.sends) throw new TypeError("offline")
      if ((body.edit as doom.Edit).runUndo !== undefined) await held.beforeUndo()
      return remote.edit(body)
    },
    since: (body, signal) => (held.reads ? Promise.reject(new TypeError("offline")) : remote.since(body, signal)),
  }
  const device = memoryStorage()
  const join = async (client: string, how: "create" | "open", wire: DoomRemote, storage = memoryStorage()) => {
    let next = 0
    const deck = await (how === "create" ? createDoomDeck : openDoomDeck)(wire, "replay", {
      once: () => `${client}-${how}-${String((next += 1))}`,
      client,
      storage,
      pause: () => Promise.resolve(),
    })
    if (!deck.ok) throw new Error(JSON.stringify(deck))
    return deck.deck
  }
  const mine = await join("a", "create", through, device)
  const theirs = await join("b", "open", remote)
  const lands = async (edit: doom.Edit) =>
    expect(await remote.edit({ deck: "replay", edit })).toMatchObject({ ok: true })
  const reload = () => join("a", "open", through, device)
  return { mine, theirs, held, lands, reload }
}

const cardAt = (deck: DoomDeck) => doom.propOf(deck.server().nodes.get(card), "box")
const madeStands = (deck: DoomDeck) => doom.isLive(deck.server().nodes.get(made))
const runUndone = (deck: DoomDeck) => deck.server().runs.get("run-1")?.undone === true
const second = agent("agent-2", [
  { node: made, prop: "type", value: "shape" },
  { node: made, prop: "parent", value: at(slide) },
])

async function placedBlock(mine: DoomDeck) {
  const pasted = doom.intentWrites(mine.view(), [{ op: "paste", piece: kpi, parent: slide }], {
    mint: mine.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  expect(mine.push(pasted.writes).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  const [value, label] = doom.childrenOf(mine.view(), root).map((child) => child.id)
  return { root, value: value!, label: label! }
}

it.each(["its sends", "its connection"])(
  "takes back an agent's edit that landed after a person pressed Undo on its run while the tab lost %s",
  async (lost) => {
    const { mine, held, lands } = await opened(start)
    await lands(agent("agent-1", [{ node: card, prop: "box", value: placed(80) }], "start"))
    await mine.catchUp()
    held.sends = true
    expect((await mine.undoRun("run-1")).ok).toBe(true)
    held.reads = lost === "its connection"
    await lands(second)
    held.sends = false
    held.reads = false
    expect(await mine.sync()).toEqual({ ok: true })
    await mine.catchUp()
    expect(cardAt(mine)).toEqual(placed(0))
    expect(madeStands(mine)).toBe(false)
    expect(runUndone(mine)).toBe(true)
    expect(mine.notices()).toEqual([])
    expect(mine.redo().ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    await mine.catchUp()
    expect(cardAt(mine)).toEqual(placed(80))
    expect(madeStands(mine)).toBe(true)
    expect(runUndone(mine)).toBe(false)
  },
)

it("keeps what the person took back and brought back when an Undo of the run is worked out again", async () => {
  const { mine, held, lands } = await opened(start)
  await lands(agent("agent-1", [{ node: card, prop: "box", value: placed(80) }], "start"))
  await mine.catchUp()
  expect(mine.push([{ node: card, prop: "box", value: placed(120) }]).ok).toBe(true)
  expect(mine.undo().ok).toBe(true)
  expect(mine.redo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await lands(agent("agent-3", [{ node: title, prop: "box", value: placed(40) }]))
  await mine.catchUp()
  held.sends = true
  expect((await mine.undoRun("run-1")).ok).toBe(true)
  await lands(second)
  held.sends = false
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(cardAt(mine)).toEqual(placed(120))
  expect(madeStands(mine)).toBe(false)
  expect(runUndone(mine)).toBe(true)
})

it("tells the person, and changes nothing, when an agent writes before each of three reworks of an Undo of its run", async () => {
  const { mine, held, lands } = await opened(start)
  await lands(agent("agent-1", [{ node: card, prop: "box", value: placed(80) }], "start"))
  await mine.catchUp()
  let written = 1
  held.beforeUndo = async () => {
    written += 1
    await lands(agent(`agent-${String(written)}`, [{ node: title, prop: "name", value: `Agent ${String(written)}` }]))
  }
  expect((await mine.undoRun("run-1")).ok).toBe(true)
  await mine.sync()
  await mine.catchUp()
  expect(written).toBe(5)
  expect(cardAt(mine)).toEqual(placed(80))
  expect(runUndone(mine)).toBe(false)
  expect(mine.pending()).toEqual([])
  expect(mine.notices()).toMatchObject([{ refused: "stale" }])
})

it("tells the person, and changes nothing, when a page reloads with an Undo of a run waiting and the run wrote again", async () => {
  const { mine, held, lands, reload } = await opened(start)
  await lands(agent("agent-1", [{ node: card, prop: "box", value: placed(80) }], "start"))
  await mine.catchUp()
  held.sends = true
  expect((await mine.undoRun("run-1")).ok).toBe(true)
  await mine.saved()
  await lands(second)
  held.sends = false
  const again = await reload()
  await again.sync()
  await again.catchUp()
  expect(cardAt(again)).toEqual(placed(80))
  expect(madeStands(again)).toBe(true)
  expect(runUndone(again)).toBe(false)
  expect(again.notices()).toMatchObject([{ refused: "stale" }])
})

it("keeps the order of edits made after an Undo of a run that is worked out again", async () => {
  const { mine, held, lands } = await opened(start)
  await lands(agent("agent-1", [{ node: card, prop: "box", value: placed(80) }], "start"))
  await mine.catchUp()
  held.sends = true
  expect((await mine.undoRun("run-1")).ok).toBe(true)
  expect(mine.push([{ node: title, prop: "name", value: "First" }]).ok).toBe(true)
  expect(mine.push([{ node: title, prop: "name", value: "Second" }]).ok).toBe(true)
  await lands(second)
  held.sends = false
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(madeStands(mine)).toBe(false)
  expect(doom.propOf(mine.server().nodes.get(title), "name")).toBe("Second")
  expect(mine.notices()).toEqual([])
})

it("leaves a block unlinked when another tab changed it after a person pressed Undo on the run that unlinked it", async () => {
  const { mine, theirs, held, lands } = await opened(styled)
  const { root, label } = await placedBlock(mine)
  await lands(
    agent(
      "agent-1",
      [
        { node: label, prop: "parent", value: at(slide) },
        { node: root, prop: "origin", value: null },
      ],
      "start",
    ),
  )
  await mine.catchUp()
  held.sends = true
  expect((await mine.undoRun("run-1")).ok).toBe(true)
  await theirs.catchUp()
  expect(theirs.push([{ node: root, prop: "radius", value: 12 }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  held.sends = false
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  const server = mine.server()
  expect(doom.parentOf(server.nodes.get(label))?.id).toBe(root)
  expect(doom.propOf(server.nodes.get(root), "radius")).toBe(12)
  expect(doom.propOf(server.nodes.get(root), "origin")).toBeUndefined()
})

it("tells the person an edit worked out on an Undo of a run is set aside when that undo is worked out again", async () => {
  const { mine, held, lands } = await opened(start)
  await lands(agent("agent-1", [{ node: card, prop: "box", value: placed(80) }], "start"))
  await mine.catchUp()
  held.sends = true
  const undone = await mine.undoRun("run-1")
  if (!undone.ok) throw new Error(JSON.stringify(undone))
  const read = mine.push([{ node: title, prop: "name", value: "Read" }], { read: mine.view() })
  if (!read.ok || !("once" in read)) throw new Error(JSON.stringify(read))
  await lands(second)
  held.sends = false
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(madeStands(mine)).toBe(false)
  expect(doom.propOf(mine.server().nodes.get(title), "name")).toBeUndefined()
  expect(mine.notices()).toMatchObject([{ once: read.once, refused: "stale", because: undone.once }])
})

const elsewhere = { slide: doom.nodeId("q:20"), layer: doom.nodeId("q:21") }
const otherRun = (count: number, writes: readonly doom.Write[]): doom.Edit => ({
  once: `other-${String(count)}`,
  author: { kind: "agent", id: "other", run: "run-other" },
  writes,
  ...(count === 1 ? { phase: "start" as const } : {}),
})

it.each(["in another slide", "on another layer of the same slide"])(
  "lands an Undo of a run at its first send while another run writes %s before every send",
  async (where) => {
    const { mine, held, lands } = await opened(start)
    await lands({
      once: "slide-b",
      author: { kind: "person", id: "setup" },
      writes: [
        { node: elsewhere.slide, prop: "type", value: "slide" },
        {
          node: elsewhere.slide,
          prop: "parent",
          value: { id: row, at: doom.orderKeyBetween(doom.orderKeyBetween(null, null), null) },
        },
        { node: elsewhere.layer, prop: "type", value: "shape" },
        { node: elsewhere.layer, prop: "parent", value: at(elsewhere.slide) },
      ],
    })
    await lands(agent("agent-1", [{ node: card, prop: "box", value: placed(80) }], "start"))
    await mine.catchUp()
    const target = where === "in another slide" ? elsewhere.layer : title
    let sends = 0
    held.beforeUndo = async () => {
      sends += 1
      await lands(otherRun(sends, [{ node: target, prop: "box", value: placed(sends) }]))
    }
    expect((await mine.undoRun("run-1")).ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    await mine.catchUp()
    expect(sends).toBe(1)
    expect(cardAt(mine)).toEqual(placed(0))
    expect(runUndone(mine)).toBe(true)
    expect(mine.notices()).toEqual([])
  },
)

it("leaves a block unlinked and lands when another run writes inside it before every send of an Undo of the run that unlinked it", async () => {
  const { mine, held, lands } = await opened(styled)
  const { root, value, label } = await placedBlock(mine)
  await lands(
    agent(
      "agent-1",
      [
        { node: label, prop: "parent", value: at(slide) },
        { node: root, prop: "origin", value: null },
      ],
      "start",
    ),
  )
  await mine.catchUp()
  let sends = 0
  held.beforeUndo = async () => {
    sends += 1
    await lands(otherRun(sends, [{ node: value, prop: "box", value: sized(sends, 200) }]))
  }
  expect((await mine.undoRun("run-1")).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  const server = mine.server()
  expect(sends).toBe(2)
  expect(doom.parentOf(server.nodes.get(label))?.id).toBe(root)
  expect(doom.propOf(server.nodes.get(root), "origin")).toBeUndefined()
  expect(doom.propOf(server.nodes.get(value), "box")).toEqual(sized(2, 200))
  expect(runUndone(mine)).toBe(true)
  expect(mine.notices()).toEqual([])
})
