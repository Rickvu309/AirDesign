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
const sized = (x: number, w: number) => ({ x, y: 0, w, h: 200, rotation: 0, flipH: false, flipV: false })
const kpi: doom.TreeNode = {
  type: "frame",
  name: "KPI",
  props: { box: sized(0, 400), origin: { block: "kpi", props: { value: "42" } } },
  children: [{ type: "shape", name: "Value", props: { box: sized(0, 200), text: words("42") } }],
}
const originOf = (deck: DoomDeck, node: doom.NodeId) => doom.propOf(deck.view().nodes.get(node), "origin")
const boxOf = (deck: DoomDeck, node: doom.NodeId) => doom.propOf(deck.view().nodes.get(node), "box")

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

it("detaches a block a tab resized inside while it still saw the block as detached and another tab relinked it", async () => {
  const { cut, mine, theirs } = await tabs(styled)
  const { root, child } = await placed(mine, theirs)
  expect(theirs.push([{ node: root, prop: "opacity", value: 0.5 }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(originOf(mine, root)).toBeUndefined()
  expect(theirs.undo().ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  cut.off = true
  expect(mine.push([{ node: child, prop: "box", value: sized(90, 140) }]).ok).toBe(true)
  cut.off = false
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  await theirs.catchUp()
  for (const tab of [mine, theirs]) {
    expect(boxOf(tab, child)).toEqual(sized(90, 140))
    expect(originOf(tab, root)).toBeUndefined()
  }
})
