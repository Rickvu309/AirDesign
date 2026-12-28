import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

import { pie } from "./blocks/prove/pie/block.js"
import { block, style } from "./index.js"
import { blockNotes } from "./noted-blocks.js"
import { callBudgetsFrom, CallBudgetError } from "./tree/index.js"

const theme = style("consulting")!.theme
const parts = ["A", "B", "C", "D", "E", "F", "G"].map((name, at) => [name, at === 0 ? 40 : 10])
const deck = () => {
  const fold = doom.doomFromTree({
    theme,
    slides: [{ children: [block("pie", {}, { theme, size: { w: 1920, h: 1080, product: "deck" } })] }],
  }).doom
  const drawn = [...fold.nodes.values()].find((node) => doom.propOf(node, "origin") !== undefined)!
  const origin = { ...doom.propOf(drawn, "origin")!, props: { parts } }
  return { ...fold, nodes: new Map([...fold.nodes, [drawn.id, { ...drawn, origin } as doom.Node]]) }
}
const looking = (fold: doom.Doom, change: Partial<doom.DeckLook>): doom.Doom => {
  const node = doom.deckNode(fold)!
  return { ...fold, nodes: new Map([...fold.nodes, [node.id, { ...node, ...change }]]) }
}

it("draws a block again for its notes only when the look differs, not when an equal one comes back", () => {
  const builds = vi.spyOn(pie, "build")
  const fold = deck()
  const slides = doom.slidesOf(fold).map(({ id }) => id)
  const notes = blockNotes(fold, slides)
  expect(notes.map(({ code }) => code)).toEqual(["block-count"])
  builds.mockClear()
  expect(blockNotes(looking(fold, { theme: structuredClone(theme) }), slides)).toEqual(notes)
  expect(builds).not.toHaveBeenCalled()
  const dark = { ...theme, colors: { ...theme.colors, accent1: theme.colors.text } }
  expect(blockNotes(looking(fold, { theme: dark }), slides)).toEqual(notes)
  expect(builds).toHaveBeenCalledTimes(1)
  builds.mockRestore()
})

it("notes a block again after a call that had no drawing time left for it", () => {
  const fold = deck()
  const slides = doom.slidesOf(fold).map(({ id }) => id)
  const refusing = () => {
    throw new CallBudgetError("This call draws more blocks than one call may.")
  }
  callBudgetsFrom(() => ({ building: refusing, built: () => undefined }))
  expect(blockNotes(fold, slides)).toEqual([])
  callBudgetsFrom(() => undefined)
  expect(blockNotes(fold, slides).map(({ code }) => code)).toEqual(["block-count"])
})
