import * as doom from "@airdesign/doom"
import { placement, sharedFoldJson, starts } from "@airdesign/doom/testing"
import { style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { at, deckNode, slide, start, tabs, title, words } from "./testing/offline-tabs.js"

const neutral = style("neutral")!.theme
const consulting = style("consulting")!.theme
const wide = { w: 1920, h: 1080 }
const vars = variablesOf(neutral, wide)
const bodyW = vars["layout.region.body.w"] as number
const faded = vars["part.bar.faded"] as number

const styled: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: neutral },
    { node: deckNode, prop: "size", value: wide },
  ],
}

const sized = (w: number) => ({ x: 0, y: 0, w, h: 200, rotation: 0, flipH: false, flipV: false })
const look = { "box.w": "layout.region.body.w", opacity: "part.bar.faded" }

const kpi = (value: string): doom.TreeNode => ({
  type: "frame",
  name: "KPI",
  props: { box: sized(bodyW), opacity: faded, origin: { block: "kpi", props: { value } }, bound: look },
  children: [{ type: "shape", name: "Value", props: { box: sized(200), text: words(value) } }],
})

type Tab = Awaited<ReturnType<typeof tabs>>["mine"]

async function settled(...all: readonly Tab[]) {
  for (const tab of all) expect(await tab.sync()).toEqual({ ok: true })
  for (const tab of all) await tab.catchUp()
  expect(sharedFoldJson(all[0]!.view())).toEqual(sharedFoldJson(all[1]!.view()))
}

function held(made: Awaited<ReturnType<typeof tabs>>) {
  let open = () => {}
  const gate = new Promise<void>((resolve) => (open = resolve))
  made.inFlight.before = () => gate
  return open
}

const node = (tab: Tab, id: doom.NodeId) => tab.view().nodes.get(id)

async function landedQueue(made: Awaited<ReturnType<typeof tabs>>, tab: Tab) {
  const opened = await made.remote.open({ deck: "replay" })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  let fold = opened.fold
  for (const edit of tab.pending()) {
    const next = doom.applyEdit(fold, { ...edit, rev: doom.rev(fold.rev + 1) })
    if (!doom.isRefusal(next)) fold = next
  }
  return sharedFoldJson(fold)
}
const switchWrites = (tab: Tab, id: doom.NodeId) =>
  tab
    .pending()
    .at(-1)!
    .writes.filter((write) => write.node === id)

it("keeps a resize another tab made while this tab's own binding change waits to send", async () => {
  const made = await tabs(styled)
  const { mine, theirs } = made
  const shape = mine.mint()
  expect(
    mine.push([
      { node: shape, prop: "type", value: "shape" },
      { node: shape, prop: "parent", value: at(slide) },
      { node: shape, prop: "box", value: sized(bodyW) },
      { node: shape, prop: "opacity", value: faded },
      { node: shape, prop: "bound", value: look },
    ]).ok,
  ).toBe(true)
  await settled(mine, theirs)
  const open = held(made)
  expect(mine.push([{ node: shape, prop: "opacity", value: 0.9 }]).ok).toBe(true)
  expect(theirs.push([{ node: shape, prop: "box", value: sized(300) }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(mine.push([{ node: deckNode, prop: "theme", value: consulting }]).ok).toBe(true)
  const wrote = switchWrites(mine, shape)
  open()
  await settled(mine, theirs)
  expect(doom.propOf(node(theirs, shape), "box")?.w).toBe(300)
  expect(doom.propOf(node(theirs, shape), "opacity")).toBe(0.9)
  expect(wrote).toEqual([])
  expect(mine.notices()).toEqual([])
})

it("shows a waiting redraw of a block another tab detached as the server will hold it", async () => {
  const made = await tabs(styled)
  const { mine, theirs } = made
  const pasted = doom.intentWrites(mine.view(), [{ op: "paste", piece: kpi("42"), parent: slide }], {
    mint: mine.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  expect(mine.push(pasted.writes).ok).toBe(true)
  await settled(mine, theirs)
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  const open = held(made)
  const redraw = doom.intentWrites(mine.view(), [{ op: "rebuild", target: root, base: kpi("42"), next: kpi("57") }], {
    mint: mine.mint,
    placement,
    starts,
  })
  if ("refused" in redraw) throw new Error(JSON.stringify(redraw))
  expect(mine.push(redraw.writes).ok).toBe(true)
  expect(
    theirs.push([
      { node: root, prop: "box", value: sized(300) },
      { node: root, prop: "opacity", value: 0.5 },
    ]).ok,
  ).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(sharedFoldJson(mine.view())).toEqual(await landedQueue(made, mine))
  expect(mine.push([{ node: deckNode, prop: "theme", value: consulting }]).ok).toBe(true)
  const wrote = switchWrites(mine, root)
  open()
  await settled(mine, theirs)
  expect(doom.propOf(node(theirs, root), "box")?.w).toBe(300)
  expect(doom.propOf(node(theirs, root), "opacity")).toBe(0.5)
  expect(wrote).toEqual([])
  expect(mine.notices().map((notice) => notice.refused)).toEqual(["stale"])
})

it("keeps a waiting undo of a delete on screen while another tab moves the line's other end, as the server takes it", async () => {
  const made = await tabs(styled)
  const { mine, theirs } = made
  const shape = mine.mint()
  const line = mine.mint()
  const ends = (start: doom.End, end: doom.End = { x: 10, y: 10 }) => ({
    kind: "line" as const,
    start,
    end,
    route: "straight" as const,
    arrows: ["none", "none"] as const,
  })
  expect(
    mine.push([
      { node: shape, prop: "type", value: "shape" },
      { node: shape, prop: "parent", value: at(slide) },
      { node: shape, prop: "box", value: sized(100) },
      { node: line, prop: "type", value: "shape" },
      { node: line, prop: "parent", value: at(slide) },
      { node: line, prop: "box", value: sized(10) },
      { node: line, prop: "geometry", value: ends({ node: shape, site: "r" }) },
    ]).ok,
  ).toBe(true)
  await settled(mine, theirs)
  expect(mine.push([{ node: shape, prop: "parent", value: null }]).ok).toBe(true)
  await settled(mine, theirs)
  const open = held(made)
  expect(mine.undo().ok).toBe(true)
  const freed = doom.propOf(node(theirs, line), "geometry")
  if (freed?.kind !== "line") throw new Error("no line")
  expect(theirs.push([{ node: line, prop: "geometry", value: { ...freed, end: { x: 40, y: 10 } } }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  const startOf = (tab: Tab) => {
    const value = doom.propOf(node(tab, line), "geometry")
    return value?.kind === "line" ? value.start : undefined
  }
  const waiting = { shape: doom.parentOf(node(mine, shape)), start: startOf(mine) }
  open()
  await settled(mine, theirs)
  expect(waiting).toEqual({ shape: at(slide), start: { node: shape, site: "r" } })
  expect({ shape: doom.parentOf(node(theirs, shape)), start: startOf(theirs) }).toEqual(waiting)
})

it("keeps a person's waiting words on screen until the server answers, when another tab wrote the same text", async () => {
  const made = await tabs(styled)
  const { mine, theirs } = made
  const open = held(made)
  expect(mine.push([{ node: title, prop: "text", value: words("Words mine") }]).ok).toBe(true)
  await theirs.catchUp()
  expect(theirs.push([{ node: title, prop: "text", value: words("Theirs") }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  const shown = doom.propOf(node(mine, title), "text")?.chars
  open()
  await mine.sync()
  await mine.catchUp()
  expect(shown).toBe("Words mine")
  expect(doom.propOf(node(mine, title), "text")?.chars).toBe("Theirs")
  expect(mine.notices().map((notice) => notice.refused)).toEqual(["stale"])
})
