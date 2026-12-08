import { BlockPropertyError, choice, filled, gridMost, list, text, type Values, counts } from "../../../block-props.js"
import { type Child, type LayoutFrame, columnFrame, noPadding, originBox, rowFrame } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { ratingLevels } from "../../../parts/rating.js"
import type { states } from "../../../parts/status-mark.js"
import { chartHeader, titleMeaning } from "../../chart.js"
import { defineBlock, type Minimum } from "../../define-block.js"
import type { Need } from "../../needs.js"
import type { JobEvidence } from "../../slide-jobs.js"
import { gridOf, readTable, ruledRows, underRule, type Column } from "../../table.js"

const scorecardRules = counts({ fewest: 3, criteria: 3, ungrouped: 10 })
const scales = ["balls", "lights"] as const
const notApplicable = "Not applicable"
const spared = /^n\/a$/iu
const digits = /^\d+$/u
const lights: Readonly<Record<string, (typeof states)[number]>> = {
  "+": "positive",
  "!": "caution",
  "-": "negative",
  "\u2212": "negative",
}
const lightScale: readonly (typeof states)[number][] = ["positive", "caution", "negative"]
const lightWords = ["On track", "At risk", "Off track"]
const ballWords = ["Very high", "High", "Moderate", "Low", "Very low"]
const band = "{space.100}"
const gutter = "{space.200}"
const notAssessed = "Not assessed"
const scorecardWidth = "{layout.region.scorecard.w}"
const markBox = {
  x: 0,
  y: 0,
  w: "{layout.region.rating.w}",
  h: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
} as const

const scorecardProps = (rows: readonly (readonly string[])[]) => ({
  title: text("", titleMeaning),
  subtitle: text("", "the scope or ordering of the scorecard, or an empty string"),
  rows: list(
    list(text(""), [], gridMost.columns),
    rows,
    gridMost.rows,
    "rows of text cells: the header first, then one row per item with a rating in each column after its name; a row that carries only a name is a group heading",
  ),
  scale: choice(scales, "balls"),
  key: list(
    filled(""),
    [],
    ballWords.length,
    "a word for each step of the scale, best first; left empty, the scale's own words are used",
  ),
})

type ScorecardProps = Values<ReturnType<typeof scorecardProps>>

function levelOf(block: string, said: string): number {
  const level = digits.test(said) ? Number(said) : -1
  if (level < 0 || level > ratingLevels)
    throw new BlockPropertyError(
      "rows",
      `${block}: a rating reads 0 to ${String(ratingLevels)} of ${String(ratingLevels)}, the quarters of a ball to fill, not ${JSON.stringify(said)}. A mark stands for a band, not a figure: put exact values in a table or a bar block.`,
    )
  return level
}

function lightOf(block: string, said: string): (typeof states)[number] {
  const state = lights[said]
  if (state === undefined || !lightScale.includes(state))
    throw new BlockPropertyError(
      "rows",
      `${block}: a status light reads +, ! or −, not ${JSON.stringify(said)}. Write the level of a Harvey ball instead, or move exact values to a table.`,
    )
  return state
}

function scorecardFrame(
  block: string,
  root: string,
  { title, subtitle, rows, scale, key }: ScorecardProps,
  kit: Kit,
): LayoutFrame {
  const grouped = rows.slice(1).map((row) => row.length === 1 && (row[0] ?? "").trim() !== "")
  const exhibit = { title: title.trim(), subtitle: subtitle.trim() }
  const titled = exhibit.title !== "" || exhibit.subtitle !== ""
  const { header, body, names, rowNames } = readTable(
    block,
    rows,
    [],
    [],
    ["Header", "Key", ...(titled ? ["Exhibit"] : [])],
  )
  const criteria = header.length - 1
  if (criteria === 0)
    throw new BlockPropertyError(
      "rows",
      `${block}: give a rating column after the item names, with its criterion as the heading.`,
    )
  if (criteria > scorecardRules.criteria)
    throw new BlockPropertyError(
      "rows",
      `${block}: rate the items on at most three criteria. Keep the criteria the decision turns on and move the rest to a second scorecard with the items in the same order.`,
    )
  if (body.length - grouped.filter(Boolean).length < scorecardRules.fewest)
    throw new BlockPropertyError(
      "rows",
      `${block}: rate at least three items. Two items on one criterion do not need a scorecard: set them side by side with the comparison block, or give the two values directly.`,
    )
  let run = 0
  for (const group of grouped) {
    run = group ? 0 : run + 1
    if (run > scorecardRules.ungrouped)
      throw new BlockPropertyError(
        "rows",
        `${block}: more than ten items in a row need named groups. Split them into groups of about five, each under a row that carries only the group's name.`,
      )
  }
  const words = key.length > 0 ? key : scale === "lights" ? lightWords : ballWords
  const steps = scale === "lights" ? lightScale.length : ratingLevels + 1
  if (words.length !== steps)
    throw new BlockPropertyError(
      "key",
      `${block}: the ${scale} scale needs ${String(steps)} words in the key, best first, or none for the scale's own words.`,
    )
  const fillsBody = kit.number(scorecardWidth) === kit.number("{layout.region.body.w}")
  const holder = (column: number, kind: "head" | "body", children: readonly Child[]): Child =>
    rowFrame(
      names[column] ?? "",
      {
        cell: { row: 0, col: column },
        ...(column === 0 || fillsBody
          ? { sizing: { w: "fill", h: "fill" } }
          : { box: markBox, sizing: { w: "fixed", h: "fill" } }),
        padding: { t: kind === "head" ? 0 : band, r: column === 0 ? gutter : 0, b: band, l: 0 },
        align: column === 0 ? "top-left" : "top-center",
      },
      children,
    )
  const missing = (said: string): Child =>
    kit.part("label", { name: "Rating", text: said, size: "caption", align: "center", emphasis: "muted" })
  const markOf = (cell: string): Child => {
    const said = cell.trim()
    if (said === "") return missing(notAssessed)
    if (spared.test(said)) return missing(notApplicable)
    return scale === "lights"
      ? kit.part("status-mark", { name: "Rating", state: lightOf(block, said), size: "large" })
      : kit.part("rating", { name: "Rating", level: levelOf(block, said) })
  }
  const heads = header.map((said, column) =>
    holder(column, "head", [
      kit.part("label", {
        name: "Name",
        text: said,
        size: "small",
        align: column === 0 ? "left" : "center",
        emphasis: "muted",
      }),
    ]),
  )
  const group = (said: string): readonly Child[] => [
    rowFrame(
      names[0] ?? "",
      {
        cell: { row: 0, col: 0, colSpan: header.length },
        sizing: { w: "fill", h: "fill" },
        padding: { t: band, r: 0, b: band, l: 0 },
      },
      [kit.part("cell", { name: "Name", text: said, weight: "bold" })],
    ),
  ]
  const item = (row: readonly string[]): readonly Child[] =>
    row.map((said, column) =>
      holder(column, "body", column === 0 ? [kit.part("cell", { name: "Name", text: said })] : [markOf(said)]),
    )
  const legend = kit.part(
    "legend",
    {
      entries: words.map((said, at) => ({
        words: said,
        labelEmphasis: "muted",
        ...(scale === "lights"
          ? { part: "status-mark", props: { state: lightScale[at] } }
          : { part: "rating", props: { level: ratingLevels - at, size: "small" } }),
      })),
      sampleSize: "native",
      spacing: "rating",
    },
    { sizing: { w: "fill", h: "hug" } },
  )
  const ratingColumn = fillsBody ? { fr: 1 } : "hug"
  const nameColumn: Column = { fr: "{layout.region.scorecard.nameShare}" }
  const grid = gridOf([nameColumn, ...header.slice(1).map(() => ratingColumn)], 0, underRule)
  return columnFrame(root, { box: originBox(scorecardWidth, 0), sizing: { w: "fixed", h: "hug" } }, [
    ...(titled
      ? [
          columnFrame("Exhibit", { sizing: { w: "fill", h: "hug" }, padding: { ...noPadding, b: "{gap.group}" } }, [
            chartHeader(exhibit, kit),
          ]),
        ]
      : []),
    legend,
    ...ruledRows(kit, {
      header: heads,
      body: body.map((row, at) => (grouped[at] === true ? group(row[0] ?? "") : item(row))),
      rowNames,
      total: false,
      grid,
      heading: (at) => grouped[at] === true,
    }),
  ])
}

export function scorecardBlock(definition: {
  readonly name: string
  readonly root: string
  readonly need: Need
  readonly evidence: JobEvidence
  readonly purpose: string
  readonly guidance: string
  readonly minimum: Minimum
  readonly rows: readonly (readonly string[])[]
}) {
  return defineBlock({
    name: definition.name,
    need: definition.need,
    evidence: definition.evidence,
    purpose: definition.purpose,
    guidance: definition.guidance,
    layout: "grid",
    minimum: definition.minimum,
    props: scorecardProps(definition.rows),
    variants: [],
    build: (props, kit) => scorecardFrame(definition.name, definition.root, props, kit),
    advice: "Cut to the items the decision turns on and keep the rest in a backup slide on the same scale.",
  })
}

export const scorecard = scorecardBlock({
  name: "scorecard",
  root: "Scorecard",
  need: "compare",
  evidence: ["Alternatives with comparable criteria"],
  purpose: "Rate a field of items.",
  minimum: { w: "{sizing.scorecard.minimum.w}" },
  guidance:
    'Items as rows, one to three criteria as the columns after the names, every item rated on the same scale. A Harvey ball reads 0 to 4 of 4, written as that number in the cell; with scale "lights" a cell reads + on track, ! at risk or − off track. An empty cell reads Not assessed and n/a reads Not applicable, so no rating is silent. Order the items by their rating, or by a stated order such as time, and put more than ten items into named groups: a row that carries only a name is a group heading. The block draws the scale once in a key above the first row; set key to your own words, best first. For exact values use a table or a bar, to pick one option of a few use the options table, and for two criteria that place each item in a quadrant use the two-by-two.',
  rows: [
    ["Initiative", "Value", "Ease of delivery", "Strategic fit"],
    ["Dynamic pricing", "4", "3", "4"],
    ["Supplier consolidation", "4", "3", "3"],
    ["Warehouse automation", "4", "2", "3"],
    ["Route optimisation", "3", "3", "3"],
    ["Packaging redesign", "3", "2", "2"],
    ["Shared service centre", "2", "2", "2"],
    ["Store format trial", "2", "1", ""],
  ],
})
