import * as doom from "@airdesign/doom"
import { placement, starts } from "@airdesign/doom/testing"
import { style } from "@airdesign/taste"
import { expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import type { DoomDeck } from "./doom-deck-types.js"
import { type DoomRemote, memoryDoomRemote } from "./doom-remote.js"
import type { Slices } from "./turn-replay.js"
import { memoryStorage } from "./doom-storage.js"
import { card, deckNode, deleted, slide, start, tabs, title, words } from "./testing/offline-tabs.js"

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
  props: {
    box: sized(0, 400),
    fills: [{ kind: "solid", color: { var: "accent1" } }],
    origin: { block: "kpi", props: { value: "42" } },
  },
  children: [{ type: "shape", name: "Value", props: { box: sized(0, 200), text: words("42") } }],
}
const paint = (accent: "accent2" | "accent3"): doom.Paint[] => [{ kind: "solid", color: { var: accent } }]
const originOf = (deck: DoomDeck, node: doom.NodeId) => doom.propOf(deck.view().nodes.get(node), "origin")

const cuttable = (remote: DoomRemote, cut: { off: boolean }): DoomRemote => {
  const reach =
    <A extends unknown[], R>(call: (...args: A) => Promise<R>) =>
    (...args: A) =>
      cut.off ? Promise.reject(new TypeError("offline")) : call(...args)
  return { ...remote, edit: reach(remote.edit), since: reach(remote.since) }
}

async function join(remote: DoomRemote, client: string, slices?: Slices) {
  let next = 0
  const opened = await (client === "a" ? createDoomDeck : openDoomDeck)(remote, "replay", {
    once: () => `${client}-${String((next += 1))}`,
    client,
    storage: memoryStorage(),
    pause: () => Promise.resolve(),
    ...(slices === undefined ? {} : { slices }),
  })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  return opened.deck
}

async function placed(mine: DoomDeck, theirs: DoomDeck) {
  const pasted = doom.intentWrites(mine.view(), [{ op: "paste", piece: kpi, parent: slide }], {
    mint: mine.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  expect(mine.push(pasted.writes).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  return { root, child: doom.childrenOf(mine.view(), root)[0]!.id }
}

it("keeps a rename another writer landed first when a tab that reopened to catch up undoes its own rename", async () => {
  const { remote, theirs } = await tabs(start)
  expect(theirs.push([deleted]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  const cut = { off: false }
  const late = await join(cuttable(remote, cut), "c")
  expect(late.view().nodes.has(title)).toBe(false)
  cut.off = true
  const other: doom.Edit = {
    once: "other-1",
    author: { kind: "person", id: "other" },
    writes: [{ node: card, prop: "name", value: "Theirs" }],
  }
  expect(await remote.edit({ deck: "replay", edit: other })).toMatchObject({ ok: true })
  expect(theirs.undo().ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  expect(late.push([{ node: card, prop: "name", value: "Mine" }]).ok).toBe(true)
  cut.off = false
  expect(await late.sync()).toEqual({ ok: true })
  await late.catchUp()
  expect(doom.propOf(late.view().nodes.get(card), "name")).toBe("Mine")
  expect(late.view().nodes.has(title)).toBe(true)
  expect(late.undo().ok).toBe(true)
  expect(await late.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(doom.propOf(theirs.view().nodes.get(card), "name")).toBe("Theirs")
})

it.each(["an edit of this tab", "nothing"])(
  "keeps another writer's detach when a behind tab's queued undo of a block layer's delete is rebuilt while %s lands",
  async (during) => {
    const remote = memoryDoomRemote(styled)
    const cut = { off: false }
    const typed: { deck?: DoomDeck | undefined } = {}
    let clock = 0
    const mine = await join(cuttable(remote, cut), "a", {
      now: () => (clock += 100),
      nextTask: async () => {
        if (during === "nothing" || typed.deck === undefined) return
        expect(typed.deck.push([{ node: title, prop: "name", value: "Typed" }]).ok).toBe(true)
        typed.deck = undefined
      },
    })
    const theirs = await join(remote, "b")
    const { root, child } = await placed(mine, theirs)
    cut.off = true
    expect(mine.push([{ node: child, prop: "parent", value: null }]).ok).toBe(true)
    expect(mine.undo().ok).toBe(true)
    expect(theirs.push([{ node: root, prop: "opacity", value: 0.9 }]).ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
    typed.deck = mine
    cut.off = false
    expect(await mine.sync()).toEqual({ ok: true })
    await mine.catchUp()
    await theirs.catchUp()
    expect(doom.parentOf(theirs.view().nodes.get(child))?.id).toBe(root)
    expect(originOf(theirs, root)).toBeUndefined()
    expect(doom.propOf(theirs.view().nodes.get(root), "opacity")).toBe(0.9)
  },
)

it("saves a behind tab's queued undo while an agent lands an edit during every slice of its rework", async () => {
  const remote = memoryDoomRemote(styled)
  const cut = { off: false }
  const writing = { deck: undefined as DoomDeck | undefined, landed: 0 }
  let clock = 0
  const mine = await join(cuttable(remote, cut), "a", {
    now: () => (clock += 100),
    nextTask: async () => {
      if (writing.deck === undefined || writing.landed >= 400) return
      writing.landed += 1
      const edit: doom.Edit = {
        once: `agent-${String(writing.landed)}`,
        author: { kind: "agent", id: "aira", run: `run-${String(writing.landed)}` },
        phase: "start",
        writes: [{ node: card, prop: "name", value: `Agent ${String(writing.landed)}` }],
      }
      expect(await remote.edit({ deck: "replay", edit })).toMatchObject({ ok: true })
      await writing.deck.catchUp()
    },
  })
  const theirs = await join(remote, "b")
  const { root, child } = await placed(mine, theirs)
  cut.off = true
  expect(mine.push([{ node: child, prop: "parent", value: null }]).ok).toBe(true)
  expect(mine.undo().ok).toBe(true)
  for (let x = 0; x < 6; x += 1)
    expect(mine.push([{ node: title, prop: "name", value: `Typed ${String(x)}` }]).ok).toBe(true)
  expect(theirs.push([{ node: root, prop: "opacity", value: 0.9 }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  writing.deck = mine
  cut.off = false
  expect(await mine.sync()).toEqual({ ok: true })
  expect(mine.pending()).toEqual([])
  expect(writing.landed).toBeLessThan(100)
  await theirs.catchUp()
  expect(doom.parentOf(theirs.view().nodes.get(child))?.id).toBe(root)
  expect(originOf(theirs, root)).toBeUndefined()
})

it("detaches a block with a move made inside it when the queued edit that had detached it is refused", async () => {
  const { cut, mine, theirs } = await tabs(styled)
  const { root, child } = await placed(mine, theirs)
  cut.off = true
  expect(
    mine.push([
      { node: root, prop: "fills", value: paint("accent2") },
      { node: root, prop: "opacity", value: 0.5 },
    ]).ok,
  ).toBe(true)
  expect(mine.push([{ node: child, prop: "box", value: sized(90, 200) }]).ok).toBe(true)
  expect(theirs.push([{ node: root, prop: "fills", value: paint("accent3") }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  cut.off = false
  await mine.sync()
  await mine.catchUp()
  expect(mine.notices()).toMatchObject([{ refused: "stale", node: root, prop: "fills" }])
  expect(originOf(mine, root)).toBeUndefined()
  await theirs.catchUp()
  expect(doom.propOf(theirs.view().nodes.get(child), "box")).toEqual(sized(90, 200))
  expect(originOf(theirs, root)).toBeUndefined()
})
