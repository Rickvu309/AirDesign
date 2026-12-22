import {
  advise,
  BlockPropertyError,
  choice,
  type Entry,
  filled,
  keysOf,
  picture,
  records,
  text,
  counts,
} from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame, noPadding, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const tileRules = counts({ fewest: 2, most: 6, oneRow: 4, columnsInTwoRows: 3, listed: 12 })
const coastDefences: readonly Entry[] = [
  { label: "Concrete armour" },
  { label: "Salt marsh" },
  { label: "Dunes" },
  { label: "Timber groynes" },
]

type Shape = "rectangle" | "rounded"

function counted(tiles: readonly Entry[]) {
  if (tiles.length < tileRules.fewest)
    advise(
      "tiles",
      "block-count",
      "one picture has nothing beside it to compare. Give two or more, or use picture-with-caption.",
    )
  if (tiles.length > tileRules.most)
    advise(
      "tiles",
      "block-count",
      `${String(tiles.length)} pictures are more than the ${String(tileRules.most)} a reader compares at a glance. Keep the strongest, or split the set across slides.`,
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
          layout: { mode: "column", gap: 0, padding: noPadding, align: "top-left" },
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
  return gridFrame(
    `Row ${String(first / columns + 1)}`,
    {
      sizing: { w: "fill", h: "fill" },
      columns: Array.from({ length: columns }, () => ({ fr: 1 })),
      rows: [{ fr: 1 }, "hug"],
      gap: "{space.200}",
    },
    tiles.flatMap(tile),
  )
}

export const pictureGrid = defineBlock({
  name: "picture-grid",
  evidence: ["Photos or screens of the real thing"],
  purpose: "Show a set of examples as equal picture tiles, each with its label.",
  guidance:
    "Give two to six tiles in the order the title implies, each a sharp photo's https address and a label of one to three words naming what it shows, all labels in the same form. Every picture is cropped to the same tile; a tile without a picture keeps its place with a plain fill. Two to four tiles sit in one row, five or six in three columns of two rows. For more, keep the strongest six or split the set across slides.",
  layout: "grid",
  minimum: { w: "{sizing.pictureGrid.minimum.w}", h: "{sizing.pictureGrid.minimum.h}" },
  props: {
    title: text("Four defences hold the coast", titleMeaning),
    tiles: records({ picture: picture(), label: filled("Timber groynes") }, coastDefences, {
      min: 1,
      max: tileRules.listed,
    }),
    shape: choice(["rectangle", "rounded"], "rectangle"),
  },
  variants: [],
  build: ({ title, tiles: given, shape }, kit) => {
    const shown = counted(given)
    const columns =
      shown.length <= tileRules.oneRow
        ? shown.length
        : Math.max(tileRules.columnsInTwoRows, Math.ceil(shown.length / 2))
    const keys = keysOf(shown.map(({ label = "" }) => label))
    const rows = Array.from({ length: Math.ceil(shown.length / columns) }, (_, at) =>
      row(shown.slice(at * columns, (at + 1) * columns), keys, at * columns, columns, shape, kit),
    )
    const tall = shown.length <= tileRules.fewest || rows.length > 1
    return columnFrame(
      "Picture grid",
      {
        box: originBox(
          columns === tileRules.columnsInTwoRows ? "{layout.region.tiles.w}" : "{layout.region.body.w}",
          tall ? "{layout.region.body.h}" : "{layout.region.tiles.h}",
        ),
        sizing: { w: "fixed", h: "fixed" },
        gap: "{gap.group}",
      },
      [...(title === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]), ...rows],
    )
  },
})
