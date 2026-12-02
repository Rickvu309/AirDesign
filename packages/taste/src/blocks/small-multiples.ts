import { BlockPropertyError, blockRules, names, type Series, series, text, keysOf, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { niceTicks, type Ticks } from "../nice-ticks.js"
import { chartFrame, noteMeaning, subtitleMeaning, suffixMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceProperty } from "./source-line.js"

const rules = blockRules({
  ...counts({ fewest: 4, most: 12, widest: 4 }),
  plotShare: 3,
  gapShare: 1,
  ...counts({ tiers: 3 }),
  margin: 0.12,
  ...counts({ crowded: 3 }),
})
const none = { t: 0, r: 0, b: 0, l: 0 } as const

type Panel = { readonly key: string; readonly row: number; readonly col: number; readonly at: number }

function readSeries(periods: readonly string[], given: readonly Series[]) {
  if (given.length < rules.fewest)
    throw new BlockPropertyError(
      "series",
      "small-multiples: give at least four categories; up to four series read in one chart, so use the line block.",
    )
  if (given.length > rules.most)
    throw new BlockPropertyError(
      "series",
      "small-multiples: show at most twelve panels; keep the twelve the message needs and fold the rest into one Others panel, or split the categories over two slides with the same scale.",
    )
  const wrong = given.find(([, values]) => values.length !== periods.length)
  if (wrong !== undefined)
    throw new BlockPropertyError(
      "series",
      `small-multiples: give ${JSON.stringify(wrong[0])} one value per period, ${String(periods.length)} values, null where there is no data`,
    )
  return given
}

const marginOf = ({ low, high }: Ticks) => (high - low) * rules.margin
const bottomOf = (ticks: Ticks) => ticks.low - marginOf(ticks)
const topOf = (ticks: Ticks) => ticks.high + marginOf(ticks)

const lineOf = (values: readonly (number | null)[], ticks: Ticks) => {
  const last = values.length - 1
  return values.map((value, at) =>
    value === null ? null : ([at / last, (topOf(ticks) - value) / (topOf(ticks) - bottomOf(ticks))] as const),
  )
}

function plotOf(
  name: string,
  cell: { row: number; col: number },
  last: number,
  ticks: Ticks,
  children: readonly Child[],
  padding: { readonly t: 0; readonly r: 0 | "{space.150}"; readonly b: 0; readonly l: 0 } = none,
): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      cell,
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "plot",
        x: { kind: "linear", min: 0, max: last },
        y: { kind: "linear", min: bottomOf(ticks), max: topOf(ticks) },
        padding,
      },
    },
    children,
  }
}

function panelOf(
  kit: Kit,
  panel: Panel,
  given: readonly Series[],
  keys: readonly string[],
  ticks: Ticks,
  last: number,
) {
  const [name, values] = given[panel.at]!
  const others = given.flatMap(([, each], at) =>
    at === panel.at || each.every((value) => value === null)
      ? []
      : [kit.part("line", { name: `Other: ${keys[at]!}`, emphasis: "muted", points: lineOf(each, ticks) })],
  )
  const empty = values.every((value) => value === null)
  const gridlines = ticks.at.flatMap((tick, at) =>
    tick === ticks.low || empty
      ? []
      : [kit.part("gridline", { name: `Gridline ${String(at + 1)}` }, { plot: { y: tick } })],
  )
  return [
    {
      type: "frame",
      name: `Title: ${panel.key}`,
      props: {
        cell: { row: panel.row * rules.tiers, col: panel.col },
        sizing: { w: "fill", h: "hug" },
        layout: {
          mode: "row",
          gap: 0,
          padding: { ...none, t: panel.row === 0 ? 0 : "{gap.group}", b: "{space.100}" },
          align: "bottom-left",
        },
      },
      children: [kit.part("label", { name: "Name", text: name, size: "small" })],
    } satisfies LayoutFrame,
    plotOf(`Panel: ${panel.key}`, { row: panel.row * rules.tiers + 1, col: panel.col }, last, ticks, [
      ...gridlines,
      kit.part("reference-line", { name: "Base line", orientation: "horizontal" }, { plot: { y: ticks.low } }),
      ...others,
      ...(empty
        ? [
            kit.part(
              "label",
              { name: "No data", text: "No data", size: "caption", emphasis: "muted", fit: "hug" },
              { plot: { x: last / 2, y: (ticks.low + ticks.high) / 2, align: "center-center" } },
            ),
          ]
        : [kit.part("line", { name: `Line: ${panel.key}`, points: lineOf(values, ticks) })]),
    ]),
  ]
}

export const smallMultiples = defineBlock({
  name: "small-multiples",
  need: "prove",
  purpose: "Compare the trend of many categories without tangled lines.",
  guidance:
    "Four to twelve categories, each a small line chart of the same measure over the same periods on one shared scale, in an order the reader can name, such as by value or by region. Each panel shows the other categories in light grey behind its own line. A missing value breaks the line; a category with no data keeps its panel and says No data. One to four series go to the line block; an exact comparison at one date to the line or bar block.",
  layout: "grid",
  minimum: blockRules({ w: 960 }),
  props: {
    title: text("Online's share of orders rose in every region; the North still trails", titleMeaning),
    subtitle: text("Orders placed online, % of all orders, by UK region, 2016 to 2025", subtitleMeaning),
    periods: names(
      ["2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025"],
      { min: 3, max: 60 },
      "different periods, oldest first, the same for every category",
    ),
    series: series(
      [
        ["London", [22, 25, 28, 31, 44, 46, 45, 47, 49, 52]],
        ["South East", [19, 21, 24, 27, 40, 41, 40, 42, 44, 46]],
        ["Midlands", [15, 17, 19, 22, 35, 36, 35, 37, 39, 41]],
        ["Wales", [13, 15, 17, 20, 32, 33, 32, 34, 36, 38]],
        ["Scotland", [12, 14, 16, 18, 30, 31, 31, 33, 34, 36]],
        ["North", [9, 10, 12, 14, 24, 25, 25, 26, 28, 30]],
      ],
      { min: 1, max: 24 },
    ),
    suffix: text("%", suffixMeaning),
    note: text("", noteMeaning),
    source: sourceProperty,
  },
  variants: [],
  advice: "Keep the panels the message needs and fold the rest into one Others panel, or split them over two slides.",
  build: ({ source, title, subtitle, periods, series: given, suffix, note }, kit) => {
    const categories = readSeries(periods, given)
    const keys = keysOf(categories.map(([name]) => name))
    const values = categories.flatMap(([, each]) => each.flatMap((value) => (value === null ? [] : [value])))
    const ticks = niceTicks(values)
    const last = periods.length - 1
    const tiers = Math.ceil(categories.length / rules.widest)
    const across = Math.ceil(categories.length / tiers)
    const panels: readonly Panel[] = categories.map((_, at) => ({
      key: keys[at]!,
      row: Math.floor(at / across),
      col: 1 + (at % across) * 2,
      at,
    }))
    const lowest = (col: number) => Math.max(...panels.filter((panel) => panel.col === col).map(({ row }) => row))
    const columns = [
      { fr: rules.gapShare },
      ...Array.from({ length: across }, (_, at) => [
        { fr: rules.plotShare },
        ...(at === across - 1 ? [] : [{ fr: rules.gapShare }]),
      ]).flat(),
    ]
    const ticksOf = (row: number) =>
      plotOf(
        `Ticks: ${String(row + 1)}`,
        { row: row * rules.tiers + 1, col: 0 },
        1,
        ticks,
        ticks.at.flatMap((tick, at) =>
          tiers >= rules.crowded && at % 2 === 1
            ? []
            : kit.part(
                "label",
                {
                  name: `Tick ${String(at + 1)}`,
                  text: `${ticks.printed[at]!}${suffix}`,
                  emphasis: "muted",
                  size: "caption",
                  align: "right",
                  fit: "hug",
                },
                {
                  plot: {
                    x: "end",
                    y: tick,
                    align: "center-right",
                  },
                },
              ),
        ),
        { ...none, r: "{space.150}" },
      )
    const periodsOf = (panel: Panel): LayoutFrame => ({
      type: "frame",
      name: `Periods: ${panel.key}`,
      props: {
        cell: { row: panel.row * rules.tiers + 2, col: panel.col },
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", gap: "{space.150}", padding: { ...none, t: "{space.100}" }, align: "top-left" },
      },
      children: [
        kit.part("label", { name: "First", text: periods[0]!, size: "caption", emphasis: "muted", fit: "hug" }),
        kit.part("label", { name: "Last", text: periods[last]!, size: "caption", emphasis: "muted", align: "right" }),
      ],
    })
    return chartFrame(
      "Small multiples",
      "{layout.region.body.w}",
      { title, subtitle, source },
      {
        type: "frame",
        name: "Plot",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "grid",
            columns,
            rows: Array.from({ length: tiers }, () => ["hug", { fr: 1 }, "hug"] as const).flat(),
            gap: 0,
            padding: none,
          },
        },
        children: [
          ...Array.from({ length: tiers }, (_, row) => ticksOf(row)),
          ...panels.flatMap((panel) => [
            ...panelOf(kit, panel, categories, keys, ticks, last),
            ...(panel.row === lowest(panel.col) ? [periodsOf(panel)] : []),
          ]),
        ],
      },
      kit,
      note,
    )
  },
})
