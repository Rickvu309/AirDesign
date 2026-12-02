import {
  BlockPropertyError,
  choice,
  type Entry,
  filled,
  keysOf,
  picture,
  records,
  text,
  counts,
} from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const tileRules = counts({ fewest: 2, most: 6, oneRow: 4, columnsInTwoRows: 3, listed: 12 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const terminalMachines: readonly Entry[] = [
  { label: "Ship-to-shore crane" },
  { label: "Straddle carrier" },
  { label: "Reach stacker" },
  { label: "Yard tractor" },
]

type Shape = "rectangle" | "rounded"

function counted(tiles: readonly Entry[]) {
  if (tiles.length < tileRules.fewest)
    throw new BlockPropertyError("tiles", "picture-grid: give two pictures or more; use picture-with-caption for one.")
  if (tiles.length > tileRules.most)
    throw new BlockPropertyError(
      "tiles",
      `picture-grid: ${String(tiles.length)} pictures are too many to compare at a glance. Keep the strongest six, or split the set across slides.`,
    )
  const unlabelled = tiles.findIndex(({ label }) => label === undefined)
  if (unlabelled !== -1)
    throw new BlockPropertyError(
      "tiles",
      `picture-grid: give tile ${String(unlabelled + 1)} a label of one to three words naming what its picture shows.`,
    )
  return tiles
}

function row(
  tiles: readonly Entry[],
  keys: readonly string[],
  first: number,
  columns: number,
  shape: Shape,
  kit: Kit,
): LayoutFrame {
  const tile = ({ picture: shown = "", label = "" }: Entry, at: number): readonly Child[] => {
    const name = `Tile: ${keys[first + at]!}`
    return [
      kit.part(
        "tile",
        { name, surface: "clear" },
        {
          cell: { row: 0, col: at },
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
          children: [kit.part("picture-mask", { name: `${name} picture`, picture: shown, shape })],
        },
      ),
      kit.part(
        "caption",
        { name: `${name} label`, text: label, size: "picture-label", ink: "inherit" },
        { cell: { row: 1, col: at } },
      ),
    ]
  }
  return {
    type: "frame",
    name: `Row ${String(first / columns + 1)}`,
    props: {
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "grid",
        columns: Array.from({ length: columns }, () => ({ fr: 1 })),
        rows: [{ fr: 1 }, "hug"],
        gap: "{space.200}",
        padding: flat,
      },
    },
    children: tiles.flatMap(tile),
  }
}

export const pictureGrid = defineBlock({
  name: "picture-grid",
  need: "show",
  purpose: "Show a set of examples as equal picture tiles, each with its label.",
  guidance:
    "Give two to six tiles in the order the title implies, each a sharp photo's https address and a label of one to three words naming what it shows, all labels in the same form. Every picture is cropped to the same tile; a tile without a picture keeps its place with a plain fill. Two to four tiles sit in one row, five or six in three columns of two rows. For more, keep the strongest six or split the set across slides.",
  layout: "grid",
  minimum: { w: "{sizing.pictureGrid.minimum.w}", h: "{sizing.pictureGrid.minimum.h}" },
  props: {
    title: text("Four machines move a box from ship to gate", titleMeaning),
    tiles: records({ picture: picture(), label: filled("Yard tractor") }, terminalMachines, {
      min: 1,
      max: tileRules.listed,
    }),
    shape: choice(["rectangle", "rounded"], "rectangle"),
  },
  variants: [],
  build: ({ title, tiles: given, shape }, kit) => {
    const shown = counted(given)
    const columns = shown.length <= tileRules.oneRow ? shown.length : tileRules.columnsInTwoRows
    const keys = keysOf(shown.map(({ label = "" }) => label))
    const rows = Array.from({ length: Math.ceil(shown.length / columns) }, (_, at) =>
      row(shown.slice(at * columns, (at + 1) * columns), keys, at * columns, columns, shape, kit),
    )
    const tall = shown.length === tileRules.fewest || rows.length > 1
    return {
      type: "frame",
      name: "Picture grid",
      props: {
        box: {
          x: 0,
          y: 0,
          w: columns === tileRules.columnsInTwoRows ? "{layout.region.tiles.w}" : "{layout.region.body.w}",
          h: tall ? "{layout.region.body.h}" : "{layout.region.tiles.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [...(title === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]), ...rows],
    }
  },
})
