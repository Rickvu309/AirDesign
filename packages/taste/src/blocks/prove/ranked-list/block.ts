import {
  advise,
  BlockPropertyError,
  choice,
  type Emphasis,
  type Row,
  rows,
  text,
  keysOf,
  counts,
} from "../../../tree/index.js"
import {
  type Child,
  type LayoutFrame,
  columnFrame,
  noPadding,
  originBox,
  plotFrame,
  rowFrame,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import {
  chartHeader,
  focusMeaning,
  lit,
  printed,
  suffixMeaning,
  titleMeaning,
  valueScale,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { type RowStack, rowStack } from "../../../families/plots/index.js"
import { sourceLine, sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ most: 11 })
const orders = ["most first", "least first"] as const
type Order = (typeof orders)[number]

const summed = /^(rest|other)\b/iu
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

function ranksOf(kit: Kit, shown: readonly Listed[], keys: readonly string[], rows: RowStack, focus: string): Child {
  return plotFrame(
    "Ranks",
    {
      box: originBox("{part.marker-number.size}", rows.height),
      sizing: { w: "fixed", h: "fixed" },
      x: { kind: "linear", min: 0, max: 1 },
      y: rows.y,
    },
    shown.flatMap((item, at): readonly Child[] =>
      item.rank === undefined
        ? []
        : [
            kit.part(
              "marker-number",
              {
                name: `Rank: ${keys[at]!}`,
                number: item.rank,
                emphasis: item.name === focus ? "emphasised" : "muted",
              },
              { plot: { y: rows.at(at) } },
            ),
          ],
    ),
  )
}

function rowOf(
  kit: Kit,
  item: Listed,
  key: string,
  at: number,
  rows: RowStack,
  value: string,
  onBar: Emphasis,
  onValue: Emphasis,
): readonly Child[] {
  const y = rows.at(at)
  return [
    kit.part(
      "label",
      { name: `Name: ${key}`, text: item.name, size: "caption", align: "right", side: "left" },
      { sizing: { w: "hug", h: "hug", maxW: "{layout.region.barNames.w}" }, plot: { x: 0, y } },
    ),
    ...(item.value === null || item.value === 0
      ? []
      : [
          kit.part(
            "bar",
            { name: `Bar: ${key}`, emphasis: onBar, orientation: "horizontal" },
            { plot: { x: [0, item.value], y: rows.across(at, kit.number("{chart.rankBar}")) } },
          ),
        ]),
    kit.part(
      "value-label",
      { name: `Value: ${key}`, text: value, emphasis: onValue, side: "right" },
      { plot: { x: item.value ?? 0, y } },
    ),
  ]
}

export const rankedList = defineBlock({
  name: "ranked-list",
  evidence: ["One measure for named groups"],
  purpose: "Rank items on one measure.",
  guidance:
    "Rank at most eleven items. Say in the subtitle what was ranked, by which measure, unit and period, and how many items are shown, such as a top ten. The rows run from the largest down, numbered from the top; set order to least first for a measure where lower is better and say so in the subtitle. A row named Rest or Other sums everything outside the selection and is drawn last after a wider gap, with no rank. A value of null prints n/a and draws no bar. Negative values go to the bar block.",
  layout: "grid",
  minimum: { w: "{sizing.rankedList.minimum.w}" },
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
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, rows: given, focus, order, suffix }, kit) => {
    const negative = given.find(([, value]) => value !== null && value < 0)
    if (negative !== undefined)
      throw new BlockPropertyError(
        "rows",
        `ranked list: ${JSON.stringify(negative[0])} is ${String(negative[1])}, and a ranked list draws every bar from one zero. Show gains and losses with the bar block, which puts the zero line between them.`,
      )
    if (given.length > rules.most)
      advise(
        "rows",
        "block-count",
        `${String(given.length)} rows are more than the ${String(rules.most)} a ranking reads well with. Keep a stated top ten and sum the rest in one row named Rest, or split the items into named groups.`,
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
    const { max } = valueScale(given).scale
    const ceiling = max / (1 - kit.number("{layout.region.rankedList.valueRoom}"))
    const nameWidth = kit.number("{layout.region.barNames.w}") - kit.number("{part.label.gap}")
    const marker = kit.number("{part.marker-number.size}")
    const rows = rowStack(
      shown.map(({ name }) => Math.max(marker, kit.labelSize(name, "caption", nameWidth).h)),
      kit.number("{space.100}"),
      (at) => (shown[at]!.apart === true ? kit.number("{space.300}") : 0),
    )
    return columnFrame(
      "Ranked list",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        chartHeader({ title, subtitle }, kit),
        rowFrame("Rows", { sizing: { w: "fill", h: "hug" }, gap: "{space.100}" }, [
          ranksOf(kit, shown, keys, rows, focus),
          plotFrame(
            "Bars",
            {
              box: originBox(0, rows.height),
              sizing: { w: "fill", h: "fixed" },
              x: { kind: "linear", min: 0, max: ceiling },
              y: rows.y,
              padding: { ...noPadding, l: "{space.150}" },
            },
            shown.flatMap((item, at) =>
              rowOf(
                kit,
                item,
                keys[at]!,
                at,
                rows,
                values[at]!,
                light.mark(item.name),
                light.value([item.name, item.value]),
              ),
            ),
          ),
        ]),
        ...sourceLine(kit, source),
      ],
    ) satisfies LayoutFrame
  },
  advice: "Keep the rows the title is about and sum the rest in one row named Rest.",
})
