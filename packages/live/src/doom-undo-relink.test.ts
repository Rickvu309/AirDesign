import * as doom from "@airdesign/doom"
import { placement, starts } from "@airdesign/doom/testing"
import { style } from "@airdesign/taste"
import { expect, it } from "vitest"
import type { DoomDeck } from "./doom-deck-types.js"
import { deckNode, slide, start, tabs, words } from "./testing/offline-tabs.js"

const styled: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: style("neutral")!.theme },
    { node: deckNode, prop: "size", value: { w: 1920, h: 1080 } },
  ],
}
const box = (x: number, y: number) => ({ x, y, w: 300, h: 80, rotation: 0, flipH: false, flipV: false })
const block = (value: string): doom.TreeNode => ({
  type: "frame",
  name: "KPI",
  props: { box: box(0, 0), origin: { block: "kpi", props: { value } } },
  children: [
    { type: "shape", name: "Value", props: { box: box(0, 0), text: words(value) } },
    { type: "shape", name: "Label", props: { box: box(0, 100), text: words("Revenue") } },
  ],
})
const valueOf = (deck: DoomDeck, root: doom.NodeId) =>
  (doom.propOf(deck.server().nodes.get(root), "origin")?.props as { readonly value?: string } | undefined)?.value
const textOf = (deck: DoomDeck, node: doom.NodeId) => doom.propOf(deck.server().nodes.get(node), "text")?.chars

it("keeps a chart linked to its old data when a person undoes a data change another tab had unlinked and linked again", async () => {
  const { mine, theirs } = await tabs(styled)
  const pasted = doom.intentWrites(mine.view(), [{ op: "paste", piece: block("42 m"), parent: slide }], {
    mint: mine.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  expect(mine.push(pasted.writes).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  const value = doom.childrenOf(mine.view(), root)[0]!.id
  const change = doom.intentWrites(
    mine.view(),
    [{ op: "rebuild", target: root, base: block("42 m"), next: block("57 m") }],
    { mint: mine.mint, placement, starts },
  )
  if ("refused" in change) throw new Error(JSON.stringify(change))
  expect(mine.push(change.writes).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(theirs.push([{ node: root, prop: "opacity", value: 0.5 }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  expect(theirs.undo().ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(valueOf(mine, root)).toBe("57 m")
  expect(mine.undo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(textOf(mine, value)).toBe("42 m")
  expect(valueOf(mine, root)).toBe("42 m")
})

async function placedChart(mine: DoomDeck) {
  const pasted = doom.intentWrites(mine.view(), [{ op: "paste", piece: block("42 m"), parent: slide }], {
    mint: mine.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  expect(mine.push(pasted.writes).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  return { root, value: doom.childrenOf(mine.view(), root)[0]!.id }
}

it("links a chart again when a person undoes a resize inside it after another tab dimmed it and undid that", async () => {
  const { mine, theirs } = await tabs(styled)
  const { root, value } = await placedChart(mine)
  expect(mine.push([{ node: value, prop: "box", value: box(0, 7) }]).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(theirs.push([{ node: root, prop: "opacity", value: 0.5 }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  expect(theirs.undo().ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(mine.undo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(doom.propOf(mine.server().nodes.get(value), "box")).toEqual(box(0, 0))
  expect(valueOf(mine, root)).toBe("42 m")
})

it("redoes a data change onto the chart's new data after another tab dimmed it and undid that", async () => {
  const { mine, theirs } = await tabs(styled)
  const { root, value } = await placedChart(mine)
  const change = doom.intentWrites(
    mine.view(),
    [{ op: "rebuild", target: root, base: block("42 m"), next: block("57 m") }],
    { mint: mine.mint, placement, starts },
  )
  if ("refused" in change) throw new Error(JSON.stringify(change))
  expect(mine.push(change.writes).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  expect(mine.undo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(theirs.push([{ node: root, prop: "opacity", value: 0.5 }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  expect(theirs.undo().ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(mine.redo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(textOf(mine, value)).toBe("57 m")
  expect(valueOf(mine, root)).toBe("57 m")
})

it("keeps a chart linked to its old data when a person undoes a data change after another tab moved the whole chart", async () => {
  const { mine, theirs } = await tabs(styled)
  const { root, value } = await placedChart(mine)
  const change = doom.intentWrites(
    mine.view(),
    [{ op: "rebuild", target: root, base: block("42 m"), next: block("57 m") }],
    { mint: mine.mint, placement, starts },
  )
  if ("refused" in change) throw new Error(JSON.stringify(change))
  expect(mine.push(change.writes).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  const at = doom.orderKeyBetween(null, doom.parentOf(theirs.view().nodes.get(root))!.at)
  expect(theirs.push([{ node: root, prop: "parent", value: { id: slide, at } }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(mine.undo().ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(textOf(mine, value)).toBe("42 m")
  expect(valueOf(mine, root)).toBe("42 m")
})
