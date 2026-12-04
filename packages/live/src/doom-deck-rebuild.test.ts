import * as doom from "@airdesign/doom"
import { sharedFoldJson, placement, starts, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { deckNode, nudge, placed, slide, start, tabs, words } from "./testing/offline-tabs.js"

const themed: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: testTheme },
    { node: deckNode, prop: "size", value: { w: 1920, h: 1080 } },
  ],
}

const block = (value: string, delta?: string): doom.TreeNode => ({
  type: "frame",
  name: "KPI",
  props: { box: placed(0), origin: { block: "kpi", props: { value, ...(delta === undefined ? {} : { delta }) } } },
  children: [
    { type: "shape", name: "Value", props: { box: placed(0), text: words(value) } },
    { type: "shape", name: "Label", props: { box: placed(0), text: words("Revenue") } },
    ...(delta === undefined ? [] : [{ type: "shape" as const, name: "Delta", props: { text: words(delta) } }]),
  ],
})

function written(view: doom.Doom, intent: doom.Intent, mint: () => doom.NodeId): readonly doom.Write[] {
  const made = doom.intentWrites(view, [intent], { mint, placement, starts })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return made.writes
}

const layer = (view: doom.Doom, parent: doom.NodeId, name: string) =>
  doom.childrenOf(view, parent).find((child) => doom.propOf(child, "name") === name)
const textOf = (view: doom.Doom, parent: doom.NodeId, name: string) =>
  doom.propOf(layer(view, parent, name), "text")?.chars

async function placedBlock() {
  const pair = await tabs(themed)
  const { mine } = pair
  expect(mine.push(written(mine.view(), { op: "paste", piece: block("42"), parent: slide }, mine.mint)).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  return { ...pair, root }
}

it("replays a rebuild made offline over another tab's edit, keeps the hand edit, and both tabs converge", async () => {
  const { cut, mine, theirs, root } = await placedBlock()
  cut.off = true
  const label = layer(mine.view(), root, "Label")!.id
  expect(mine.push([{ node: label, prop: "text", value: words("Net revenue") }]).ok).toBe(true)
  const rebuild: doom.Intent = { op: "rebuild", target: root, base: block("42"), next: block("57", "+12%") }
  expect(mine.push(written(mine.view(), rebuild, mine.mint)).ok).toBe(true)
  await theirs.catchUp()
  expect(theirs.push(nudge(40)).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  cut.off = false
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(mine.notices()).toEqual([])
  expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(mine.view()))
  const view = theirs.view()
  expect(doom.propOf(view.nodes.get(root), "origin")).toEqual({ block: "kpi", props: { value: "57", delta: "+12%" } })
  expect([textOf(view, root, "Value"), textOf(view, root, "Label"), textOf(view, root, "Delta")]).toEqual([
    "57",
    "Net revenue",
    "+12%",
  ])
})

it("takes a rebuild back in one undo, for both tabs", async () => {
  const { mine, theirs, root } = await placedBlock()
  const rebuild: doom.Intent = { op: "rebuild", target: root, base: block("42"), next: block("57", "+12%") }
  expect(mine.push(written(mine.view(), rebuild, mine.mint)).ok).toBe(true)
  expect(mine.undo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  const view = theirs.view()
  expect(doom.propOf(view.nodes.get(root), "origin")).toEqual({ block: "kpi", props: { value: "42" } })
  expect(doom.childrenOf(view, root).map((child) => doom.propOf(child, "name"))).toEqual(["Value", "Label"])
  expect(textOf(view, root, "Value")).toBe("42")
})
