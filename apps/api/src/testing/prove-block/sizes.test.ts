import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { built, decks, faultsOf, onSlide } from "./shared.js"
import { sizesBox } from "./sizes.js"

it("passes a block whose resize and undo bring back every field, mark and link, whatever order the undo writes them in", () => {
  expect(sizesBox("options-table")).toMatchObject({ box: "Sizes", status: "PASS" })
})

it.each(["context-map", "threat-model"])(
  "passes %s, whose labels beside a link in the last column stay inside its frame at every size and resize",
  (name) => {
    expect(sizesBox(name)).toMatchObject({ box: "Sizes", status: "PASS" })
  },
)

const painted = (tree: doom.TreeNode, name: string): doom.TreeNode => ({
  ...tree,
  ...(tree.name === name ? { props: { ...tree.props, fills: [{ kind: "solid", color: { var: "accent1" } }] } } : {}),
  ...(tree.children === undefined ? {} : { children: tree.children.map((child) => painted(child, name)) }),
})

it("counts a layer past the block's frame only where it paints", () => {
  const { deck } = decks[0]!
  const drawn = built("cache-pattern", {}, deck)
  if (drawn.kind !== "drawn") throw new Error(`cache-pattern did not draw: ${drawn.kind}`)
  const quiet = onSlide(drawn.tree, deck)
  expect(faultsOf(quiet.fold, quiet.slide)).toEqual([])
  const filled = onSlide(painted(drawn.tree, "Route key"), deck)
  expect(faultsOf(filled.fold, filled.slide)).toContain(`"Route key" lies 16 px outside the block's frame`)
})
