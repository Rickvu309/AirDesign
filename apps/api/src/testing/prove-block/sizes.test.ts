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

const past = (tree: doom.TreeNode, name: string, by: number): doom.TreeNode => {
  const box = (tree.props as { readonly box?: { readonly w: number } } | undefined)?.box
  const spare = {
    type: "frame",
    name: "Past the frame",
    props: {
      box: { x: (box?.w ?? 0) - by, y: 0, w: 2 * by, h: by, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
      absolute: true,
    },
  } as doom.TreeNode
  return {
    ...tree,
    ...(tree.children === undefined
      ? {}
      : {
          children: [...tree.children.map((child) => past(child, name, by)), ...(tree.name === name ? [spare] : [])],
        }),
  }
}

const painted = (tree: doom.TreeNode, name: string): doom.TreeNode => ({
  ...tree,
  ...(tree.name === name ? { props: { ...tree.props, fills: [{ kind: "solid", color: { var: "accent1" } }] } } : {}),
  ...(tree.children === undefined ? {} : { children: tree.children.map((child) => painted(child, name)) }),
})

it("counts a layer past the block's frame only where it paints", () => {
  const { deck } = decks[0]!
  const drawn = built("cache-pattern", {}, deck)
  if (drawn.kind !== "drawn") throw new Error(`cache-pattern did not draw: ${drawn.kind}`)
  const beyond = past(drawn.tree, "Cache routes", 16)
  const quiet = onSlide(beyond, deck)
  expect(faultsOf(quiet.fold, quiet.slide)).toEqual([])
  const filled = onSlide(painted(beyond, "Past the frame"), deck)
  expect(faultsOf(filled.fold, filled.slide)).toContain(`"Past the frame" lies 16 px outside the block's frame`)
})
