import type { Theme, TreeNode, Variables } from "@airdesign/doom"
import { BlockPropertyError, blockRules, choice, type Emphasis, type Row, rows, text, keysOf } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/definition.js"
import { chartHeader, focusMeaning, lit, printed, suffixMeaning, titleMeaning, valueScale } from "./chart.js"
import { defineBlock } from "./definition.js"
import { laidOut } from "./laid-out.js"

const rules = blockRules({ most: 11, valueRoom: 0.12 })
const orders = ["most first", "least first"] as const
type Order = (typeof orders)[number]

const summed = /^(rest|other)\b/iu
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const noValue = "n/a"

const subtitleMeaning =
  'text naming what was ranked, by which measure, unit and period, and how many items are shown, such as "Top 10 of 86 European cities by store sales, FY26, $M"'

type Listed = {
  readonly name: string
  readonly value: number | null
  readonly rank?: number
  readonly apart?: boolean
}

const byName = (a: Listed, b: Listed) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)

function ranked(items: readonly Listed[], order: Order): readonly Listed[] {
  const byValue = (a: Listed, b: Listed) =>
    (order === "most first" ? 1 : -1) * ((b.value ?? 0) - (a.value ?? 0)) || byName(a, b)
  const sorted = items.toSorted(byValue)
  let rank = 0
  return sorted.map((item, at) => {
    if (item.value !== sorted[at - 1]?.value) rank = at + 1
    return { ...item, rank }
  })
}

function listed(given: readonly Row[], order: Order): readonly Listed[] {
  const items: readonly Listed[] = given.map(([name, value]) => ({ name, value }))
  const held = items.filter(({ name }) => !summed.test(name))
  return [
    ...ranked(
      held.filter(({ value }) => value !== null),
      order,
    ),
    ...held.filter(({ value }) => value === null).toSorted(byName),
    ...items
      .filter(({ name }) => summed.test(name))
      .toSorted(byName)
      .map((item, at) => ({ ...item, apart: at === 0 })),
  ]
}

const marksOf = (kit: Kit, item: Listed, key: string, at: number, light: Emphasis): readonly Child[] =>
  item.rank === undefined
    ? []
    : [
        kit.part(
          "marker-number",
          { name: `Rank: ${key}`, number: item.rank, emphasis: light },
          { cell: { row: at - 1, col: 0 } },
        ),
      ]

function nameOf(kit: Kit, item: Listed, key: string, at: number): Child {
  return {
    type: "frame",
    name: `Item: ${key}`,
    props: {
      cell: { row: at - 1, col: 1 },
      box: { x: 0, y: 0, w: "{layout.region.barNames.w}", h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fill" },
      layout: {
        mode: "row",
        gap: 0,
        padding: { ...none, t: item.apart ? "{space.300}" : 0, r: "{space.150}", l: "{space.150}" },
        align: "center-right",
      },
    },
    children: [kit.part("label", { name: `Name: ${key}`, text: item.name, size: "caption", align: "right" })],
  }
}

function trackOf(
  kit: Kit,
  item: Listed,
  key: string,
  at: number,
  ceiling: number,
  value: string,
  onBar: Emphasis,
  onValue: Emphasis,
): Child {
  const bar =
    item.value === null || item.value === 0
      ? []
      : [
          kit.part(
            "bar",
            { name: `Bar: ${key}`, emphasis: onBar, orientation: "horizontal" },
            { plot: { x: [0, item.value], y: 0 } },
          ),
        ]
  return {
    type: "frame",
    name: `Track: ${key}`,
    props: {
      cell: { row: at - 1, col: 2 },
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "plot",
        x: { kind: "linear", min: 0, max: ceiling },
        y: { kind: "band", count: 1, share: 1, max: "{chart.rankBar}" },
        padding: { ...none, t: item.apart ? "{space.300}" : 0 },
      },
    },
    children: [
      ...bar,
      kit.part(
        "value-label",
        { name: `Value: ${key}`, text: value, emphasis: onValue, side: "right" },
        { plot: { x: item.value ?? 0, y: 0 } },
      ),
    ],
  }
}

function fitRows(tree: TreeNode, theme: Theme, variables: Variables) {
  const h = Number(variables["layout.region.body.h"])
  const drawn = laidOut(tree, theme, h)
  if (drawn === undefined || drawn.box.h <= h) return
  const count = (tree.children?.[1]?.children?.length ?? 0) / 2
  throw new BlockPropertyError(
    "rows",
    `ranked list: the header and ${String(count)} rows need ${String(Math.ceil(drawn.box.h))} px and a slide's body holds ${String(Math.floor(h))} px. Keep the rows the title is about and sum the rest in one row named Rest, or give the items shorter names.`,
  )
}

export const rankedList = defineBlock({
  name: "ranked-list",
  need: "prove",
  purpose: "Rank items on one measure.",
  guidance:
    "Rank at most eleven items. Say in the subtitle what was ranked, by which measure, unit and period, and how many items are shown, such as a top ten. The rows run from the largest down, numbered from the top; set order to least first for a measure where lower is better and say so in the subtitle. A row named Rest or Other sums everything outside the selection and is drawn last after a wider gap, with no rank. A value of null prints n/a and draws no bar. Negative values go to the bar block.",
  layout: "grid",
  minimum: blockRules({ w: 624 }),
  props: {
    title: text("London brings in twice the sales of any other city", titleMeaning),
    subtitle: text("Top 10 of 86 European cities by store sales, FY26, $M", subtitleMeaning),
    rows: rows([
      ["London", 412],
      ["Paris", 196],
      ["Berlin", 174],
      ["Madrid", 138],
      ["Milan", 121],
      ["Amsterdam", 94],
      ["Stockholm", 76],
      ["Warsaw", 63],
      ["Brussels", 54],
      ["Copenhagen", 47],
    ]),
    focus: text("London", focusMeaning),
    order: choice(orders, "most first"),
    suffix: text("", suffixMeaning),
  },
  variants: [],
  build: ({ title, subtitle, rows: given, focus, order, suffix }, kit) => {
    const negative = given.find(([, value]) => value !== null && value < 0)
    if (negative !== undefined)
      throw new BlockPropertyError(
        "rows",
        `ranked list: ${JSON.stringify(negative[0])} is ${String(negative[1])}, and a ranked list draws every bar from one zero. Show gains and losses with the bar block, which puts the zero line between them.`,
      )
    if (given.length > rules.most)
      throw new BlockPropertyError(
        "rows",
        `ranked list: you gave ${String(given.length)} rows and a ranking holds at most ${String(rules.most)}. Keep a stated top ten and sum the rest in one row named Rest, or split the items into named groups.`,
      )
    const shown = listed(given, order)
    const light = lit(
      "ranked list",
      shown.map(({ name, value }) => [name, value] as Row),
      focus,
    )
    const values = printed(
      shown.map(({ name, value }) => [name, value] as Row),
      suffix,
      noValue,
    )
    const keys = keysOf(shown.map(({ name }) => name))
    const { max } = valueScale(given)
    const ceiling = max / (1 - rules.valueRoom)
    return {
      type: "frame",
      name: "Ranked list",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: none, align: "top-left" },
      },
      children: [
        chartHeader({ title, subtitle }, kit),
        {
          type: "frame",
          name: "Rows",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: ["hug", "hug", { fr: 1 }],
              rows: shown.map(() => "hug" as const),
              gap: "{space.100}",
              padding: none,
            },
          },
          children: shown.flatMap((item, at): readonly Child[] => {
            const row: Row = [item.name, item.value]
            const key = keys[at]!
            return [
              ...marksOf(kit, item, key, at + 1, item.name === focus ? "emphasised" : "muted"),
              nameOf(kit, item, key, at + 1),
              trackOf(kit, item, key, at + 1, ceiling, values[at]!, light.mark(item.name), light.value(row)),
            ]
          }),
        },
      ],
    } satisfies LayoutFrame
  },
  fit: fitRows,
})
