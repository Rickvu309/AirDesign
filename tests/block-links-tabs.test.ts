import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck, type DoomRemote } from "@airdesign/live"
import { placement, sharedFoldJson, starts, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

const id = doom.nodeId
const [deckNode, row, slide, neighbour, holder] = [id("w:1"), id("w:2"), id("w:3"), id("w:4"), id("w:5")] as const
const first = doom.orderKeyBetween(null, null)
const at = (parent: doom.NodeId, key: doom.OrderKey = first) => ({ id: parent, at: key })
const box = (x: number, y: number) => ({ x, y, w: 300, h: 80, rotation: 0, flipH: false, flipV: false })
const words = (chars: string): doom.Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
})

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: deckNode, prop: "theme", value: testTheme },
    { node: deckNode, prop: "size", value: { w: 1920, h: 1080 } },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
  ],
}

const block = (value: string): doom.TreeNode => ({
  type: "frame",
  name: "KPI",
  props: { box: box(0, 0), origin: { block: "kpi", props: { value } } },
  children: [
    { type: "shape", name: "Value", props: { box: box(0, 0), text: words(value) } },
    { type: "shape", name: "Label", props: { box: box(0, 100), text: words("Revenue") } },
  ],
})

async function tabs() {
  const remote: DoomRemote = memoryDoomRemote(start)
  const cut = { off: false, sends: false }
  const reachable =
    <A extends unknown[], R>(call: (...args: A) => Promise<R>, sending = false) =>
    async (...args: A) => {
      if (cut.off || (sending && cut.sends)) throw new TypeError("offline")
      return call(...args)
    }
  const join = async (client: string, how: "create" | "open", through: DoomRemote) => {
    let next = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(through, "replay", {
      once: () => `${client}-${String((next += 1))}`,
      client,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const behind = await join("a", "create", {
    ...remote,
    edit: reachable((...args: Parameters<DoomRemote["edit"]>) => remote.edit(...args), true),
    since: reachable((...args: Parameters<DoomRemote["since"]>) => remote.since(...args)),
  })
  const ahead = await join("b", "open", remote)
  return { cut, behind, ahead }
}

type Tab = Awaited<ReturnType<typeof tabs>>["ahead"]

function written(tab: Tab, intent: doom.Intent): readonly doom.Write[] {
  const made = doom.intentWrites(tab.view(), [intent], { mint: tab.mint, placement, starts })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return made.writes
}

const named = (view: doom.Doom, parent: doom.NodeId, name: string) =>
  doom.childrenOf(view, parent).find((child) => doom.propOf(child, "name") === name)!

async function settle(...all: readonly Tab[]) {
  for (const tab of all) expect(await tab.sync()).toEqual({ ok: true })
  for (const tab of all) await tab.catchUp()
  expect(sharedFoldJson(all[0]!.view())).toEqual(sharedFoldJson(all[1]!.view()))
}

it("keeps a block unlinked by one tab when a tab that was behind detaches it, undoes that, and changes its data", async () => {
  const { cut, behind, ahead } = await tabs()
  expect(behind.push(written(behind, { op: "paste", piece: block("42 m"), parent: slide })).ok).toBe(true)
  await settle(behind, ahead)
  const root = doom.childrenOf(ahead.view(), slide).at(-1)!.id
  const value = named(ahead.view(), root, "Value").id
  const label = named(ahead.view(), root, "Label").id

  cut.off = true
  expect(ahead.push([{ node: root, prop: "radius", value: 12 }]).ok).toBe(true)
  expect(ahead.push([{ node: label, prop: "name", value: "Caption" }]).ok).toBe(true)
  expect(await ahead.sync()).toEqual({ ok: true })

  expect(behind.push([{ node: value, prop: "box", value: box(40, 0) }]).ok).toBe(true)
  expect(doom.propOf(behind.view().nodes.get(root), "origin")).toBeUndefined()
  expect(behind.undo().ok).toBe(true)
  expect(doom.propOf(behind.view().nodes.get(root), "origin")).toEqual({ block: "kpi", props: { value: "42 m" } })
  const change = written(behind, { op: "rebuild", target: root, base: block("42 m"), next: block("57 m") })
  expect(behind.push(change).ok).toBe(true)
  cut.off = false
  await settle(behind, ahead)

  const shown = ahead.view()
  expect(doom.propOf(shown.nodes.get(root), "origin")).toBeUndefined()
  expect(doom.propOf(shown.nodes.get(root), "radius")).toBe(12)
  expect(doom.propOf(shown.nodes.get(label), "name")).toBe("Caption")
  expect(doom.propOf(shown.nodes.get(value), "box")).toEqual(box(0, 0))
  expect(doom.propOf(shown.nodes.get(value), "text")?.chars).toBe("42 m")
  expect(behind.notices()).toEqual([expect.objectContaining({ once: expect.any(String), refused: "stale" })])
})

it.each(["before", "after"])(
  "keeps a block unlinked when both tabs unlink it and one undoes its own unlink, with the other tab's unlink landing %s it",
  async (theirs) => {
    const { cut, behind, ahead } = await tabs()
    expect(behind.push(written(behind, { op: "paste", piece: block("42 m"), parent: slide })).ok).toBe(true)
    await settle(behind, ahead)
    const root = doom.childrenOf(ahead.view(), slide).at(-1)!.id
    const value = named(ahead.view(), root, "Value").id
    const unlinkTheirs = async () => {
      expect(ahead.push([{ node: root, prop: "radius", value: 12 }]).ok).toBe(true)
      expect(await ahead.sync()).toEqual({ ok: true })
    }
    cut.off = true
    if (theirs === "before") await unlinkTheirs()
    expect(behind.push([{ node: value, prop: "box", value: box(40, 0) }]).ok).toBe(true)
    cut.off = false
    expect(await behind.sync()).toEqual({ ok: true })
    if (theirs === "after") await unlinkTheirs()
    await settle(behind, ahead)
    expect(behind.undo().ok).toBe(true)
    await settle(behind, ahead)

    const shown = ahead.view()
    expect(doom.propOf(shown.nodes.get(root), "origin")).toBeUndefined()
    expect(doom.propOf(shown.nodes.get(root), "radius")).toBe(12)
    expect(doom.propOf(shown.nodes.get(value), "box")).toEqual(box(0, 0))
  },
)

it("links a block again when a tab undoes its own unlink and no other tab touched the link", async () => {
  const { behind, ahead } = await tabs()
  expect(behind.push(written(behind, { op: "paste", piece: block("42 m"), parent: slide })).ok).toBe(true)
  await settle(behind, ahead)
  const root = doom.childrenOf(ahead.view(), slide).at(-1)!.id
  const value = named(ahead.view(), root, "Value").id
  expect(behind.push([{ node: value, prop: "box", value: box(40, 0) }]).ok).toBe(true)
  await settle(behind, ahead)
  expect(doom.propOf(ahead.view().nodes.get(root), "origin")).toBeUndefined()
  expect(behind.undo().ok).toBe(true)
  await settle(behind, ahead)
  expect(doom.propOf(ahead.view().nodes.get(root), "origin")).toEqual({ block: "kpi", props: { value: "42 m" } })
})

const inside: Readonly<Record<string, (label: doom.NodeId) => readonly doom.Write[]>> = {
  resizes: (label) => [{ node: label, prop: "box", value: { ...box(0, 100), w: 500 } }],
  moves: (label) => [{ node: label, prop: "box", value: box(90, 140) }],
  rounds: (label) => [{ node: label, prop: "radius", value: 12 }],
  dims: (label) => [{ node: label, prop: "opacity", value: 0.4 }],
  recolours: (label) => [{ node: label, prop: "fills", value: [{ kind: "solid", color: { var: "accent3" } }] }],
  "does nothing to": () => [],
}

it.each([
  ["resizes", 1],
  ["resizes", 3],
  ["moves", 1],
  ["rounds", 2],
  ["dims", 2],
  ["recolours", 1],
  ["does nothing to", 1],
  ["does nothing to", 3],
] as const)(
  "an undo of an unlink made offline links the block again only when no other tab changed a layer inside it, unmarked while the block was unlinked: the other tab %s a layer, behind %i queued undos",
  async (change, steps) => {
    const { cut, behind, ahead } = await tabs()
    expect(behind.push(written(behind, { op: "paste", piece: block("42 m"), parent: slide })).ok).toBe(true)
    await settle(behind, ahead)
    const root = doom.childrenOf(ahead.view(), slide).at(-1)!.id
    const value = named(ahead.view(), root, "Value").id
    const label = named(ahead.view(), root, "Label").id
    for (let step = 1; step <= steps; step += 1) {
      expect(behind.push([{ node: value, prop: "box", value: box(40 * step, 0) }]).ok).toBe(true)
      await settle(behind, ahead)
    }
    const theirs = inside[change]!(label)

    cut.off = true
    for (let step = 1; step <= steps; step += 1) expect(behind.undo().ok).toBe(true)
    expect(doom.propOf(behind.view().nodes.get(root), "origin")).toEqual({ block: "kpi", props: { value: "42 m" } })
    if (theirs.length > 0) expect(ahead.push(theirs).ok).toBe(true)
    expect(await ahead.sync()).toEqual({ ok: true })
    cut.off = false
    await settle(behind, ahead)

    const shown = ahead.view()
    expect(doom.propOf(shown.nodes.get(value), "box")).toEqual(box(0, 0))
    for (const write of theirs) expect(doom.propOf(shown.nodes.get(label), write.prop as "box")).toEqual(write.value)
    expect(doom.propOf(shown.nodes.get(root), "origin")).toEqual(
      theirs.length > 0 ? undefined : { block: "kpi", props: { value: "42 m" } },
    )
    expect(behind.notices()).toEqual([])
  },
)

it("keeps showing queued undos that link a block again while their sends wait and the tab catches up with another tab's edit elsewhere", async () => {
  const { cut, behind, ahead } = await tabs()
  expect(behind.push(written(behind, { op: "paste", piece: block("42 m"), parent: slide })).ok).toBe(true)
  await settle(behind, ahead)
  const root = doom.childrenOf(ahead.view(), slide).at(-1)!.id
  const value = named(ahead.view(), root, "Value").id
  for (let step = 1; step <= 2; step += 1) {
    expect(behind.push([{ node: value, prop: "box", value: box(40 * step, 0) }]).ok).toBe(true)
    await settle(behind, ahead)
  }
  cut.sends = true
  expect(behind.undo().ok).toBe(true)
  expect(behind.undo().ok).toBe(true)
  expect(
    ahead.push([
      { node: neighbour, prop: "type", value: "shape" },
      { node: neighbour, prop: "parent", value: at(slide) },
    ]).ok,
  ).toBe(true)
  expect(await ahead.sync()).toEqual({ ok: true })
  await behind.catchUp()
  expect(doom.parentOf(behind.view().nodes.get(neighbour))?.id).toBe(slide)
  expect(doom.propOf(behind.view().nodes.get(value), "box")).toEqual(box(0, 0))
  expect(doom.propOf(behind.view().nodes.get(root), "origin")).toEqual({ block: "kpi", props: { value: "42 m" } })
  cut.sends = false
  await settle(behind, ahead)
  expect(doom.propOf(ahead.view().nodes.get(root), "origin")).toEqual({ block: "kpi", props: { value: "42 m" } })
})

it("leaves a layer in the frame another tab moved it into when this tab duplicates the layer it was placed beside", async () => {
  const { cut, behind, ahead } = await tabs()
  const frame: doom.Write[] = [
    { node: holder, prop: "type", value: "frame" },
    { node: holder, prop: "parent", value: at(slide, doom.orderKeyBetween(first, null)) },
    { node: holder, prop: "box", value: box(800, 0) },
  ]
  expect(behind.push(frame).ok).toBe(true)
  await settle(behind, ahead)
  cut.off = true
  const chart = behind.mint()
  expect(
    behind.push([
      { node: chart, prop: "type", value: "shape" },
      { node: chart, prop: "parent", value: at(slide) },
      { node: chart, prop: "box", value: box(0, 0) },
    ]).ok,
  ).toBe(true)
  expect(
    ahead.push([
      { node: neighbour, prop: "type", value: "shape" },
      { node: neighbour, prop: "parent", value: at(slide) },
      { node: neighbour, prop: "box", value: box(0, 200) },
    ]).ok,
  ).toBe(true)
  expect(await ahead.sync()).toEqual({ ok: true })
  cut.off = false
  await settle(behind, ahead)
  expect(doom.parentOf(ahead.view().nodes.get(neighbour))).toEqual(doom.parentOf(ahead.view().nodes.get(chart)))

  cut.off = true
  expect(ahead.push([{ node: neighbour, prop: "parent", value: at(holder) }]).ok).toBe(true)
  expect(await ahead.sync()).toEqual({ ok: true })
  expect(behind.push(written(behind, { op: "copy", targets: [chart] })).ok).toBe(true)
  cut.off = false
  await settle(behind, ahead)

  expect(doom.parentOf(ahead.view().nodes.get(neighbour))?.id).toBe(holder)
  expect(doom.childrenOf(ahead.view(), slide).map((layer) => layer.id)).toEqual([chart, holder])
  expect(behind.notices()).toEqual([expect.objectContaining({ refused: "stale", node: neighbour, prop: "parent" })])
})
