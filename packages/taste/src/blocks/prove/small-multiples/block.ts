import { advise, BlockPropertyError, names, type Series, series, text, keysOf, counts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, gridFrame, noPadding, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { niceTicks, tickKey, type Ticks } from "../../../tree/index.js"
import {
  axisTicks,
  chartFrame,
  noteMeaning,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({
  fewest: 4,
  most: 12,
  listed: 24,
  widest: 4,
  rows: 3,
  tiers: 3,
  crowded: 3,
  periods: 3,
  mostPeriods: 60,
})
type Panel = { readonly key: string; readonly row: number; readonly col: number; readonly at: number }

function readSeries(periods: readonly string[], given: readonly Series[]) {
  if (given.length < rules.fewest)
    advise(
      "series",
      "block-count",
      `Separate panels read best with ${String(rules.fewest)} categories or more, and this chart has ${String(given.length)}. Show up to four series in one chart with the line block.`,
    )
  if (given.length > rules.most)
    advise(
      "series",
      "block-count",
      `${String(given.length)} panels are more than the ${String(rules.most)} that read well. Keep the panels the message needs and fold the rest into one Others panel, or split the categories over two slides with the same scale.`,
    )
  if (periods.length < rules.periods)
    advise(
      "periods",
      "block-count",
      `${String(periods.length)} periods show a change, not a trend. Give ${String(rules.periods)} or more, or use the slope block.`,
    )
  const wrong = given.find(([, values]) => values.length !== periods.length)
  if (wrong !== undefined)
    throw new BlockPropertyError(
      "series",
      `small-multiples: give ${JSON.stringify(wrong[0])} one value per period, ${String(periods.length)} values, null where there is no data`,
    )
  return given
}

type Axis = { readonly min: number; readonly max: number }

const lineOf = (values: readonly (number | null)[], { min, max }: Axis) => {
  const last = values.length - 1
  return values.map((value, at) => (value === null ? null : ([at / last, (max - value) / (max - min)] as const)))
}

function plotOf(
  name: string,
  cell: { row: number; col: number },
  last: number,
  axis: Axis,
  children: readonly Child[],
  padding: { readonly t: 0; readonly r: 0 | "{space.150}"; readonly b: 0; readonly l: 0 } = noPadding,
  kit?: Kit,
) {
  const place = {
    cell,
    sizing: { w: "fill", h: "fill" },
    layout: {
      mode: "plot",
      x: { kind: "linear", min: 0, max: last },
      y: { kind: "linear", ...axis },
      padding,
    },
  } satisfies LayoutFrame["props"]
  return kit === undefined
    ? ({ type: "frame", name, props: place, children } satisfies LayoutFrame)
    : kit.part("tile", { name, surface: "clear" }, { ...place, children })
}

function panelOf(
  kit: Kit,
  panel: Panel,
  given: readonly Series[],
  keys: readonly string[],
  ticks: Ticks,
  axis: Axis,
  last: number,
) {
  const [name, values] = given[panel.at]!
  const others = given.flatMap(([, each], at) =>
    at === panel.at || each.every((value) => value === null)
      ? []
      : [kit.part("line", { name: `Other: ${keys[at]!}`, emphasis: "muted", points: lineOf(each, axis) })],
  )
  const empty = values.every((value) => value === null)
  const guides = kit.part("value-axis", {
    ticks: empty
      ? []
      : axisTicks(ticks)
          .slice(1)
          .map((tick) => ({ ...tick, text: null })),
    gridlines: "all",
  })
  return [
    rowFrame(
      `Title: ${panel.key}`,
      {
        cell: { row: panel.row * rules.tiers, col: panel.col },
        sizing: { w: "fill", h: "hug" },
        padding: { ...noPadding, t: panel.row === 0 ? 0 : "{gap.group}", b: "{space.100}" },
        align: "bottom-left",
      },
      [kit.part("label", { name: "Name", text: name, size: "small" })],
    ) satisfies LayoutFrame,
    plotOf(
      `Panel: ${panel.key}`,
      { row: panel.row * rules.tiers + 1, col: panel.col },
      last,
      axis,
      [
        guides,
        kit.part("value-axis", {
          side: "bottom",
          ticks: [],
          baseline: "default",
          baselineAt: ticks.low,
          baselineName: "Base line",
        }),
        ...others,
        ...(empty
          ? [
              kit.part(
                "label",
                { name: "No data", text: "No data", size: "caption", emphasis: "muted", fit: "hug" },
                { plot: { x: last / 2, y: (ticks.low + ticks.high) / 2, align: "center-center" } },
              ),
            ]
          : [kit.part("line", { name: `Line: ${panel.key}`, points: lineOf(values, axis) })]),
      ],
      noPadding,
      kit,
    ),
  ]
}

export const smallMultiples = defineBlock({
  name: "small-multiples",
  evidence: ["One or more measures across many periods"],
  purpose: "Compare the trend of many categories without tangled lines.",
  guidance:
    "Four to twelve categories, each a small line chart of the same measure over the same periods on one shared scale, in an order the reader can name, such as by value or by region. Each panel shows the other categories in light grey behind its own line. A missing value breaks the line; a category with no data keeps its panel and says No data. One to four series go to the line block; an exact comparison at one date to the line or bar block.",
  layout: "grid",
  minimum: { w: "{sizing.smallMultiples.minimum.w}" },
  props: {
    title: text("Online's share of orders rose in every region; the North still trails", titleMeaning),
    subtitle: text("Orders placed online, % of all orders, by UK region, 2016 to 2025", subtitleMeaning),
    periods: names(
      ["2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025"],
      { min: 2, max: rules.mostPeriods },
      "different periods, oldest first, the same for every category; three or more read best",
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
      { min: 1, max: rules.listed },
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
    const margin = (ticks.high - ticks.low) * kit.number("{layout.region.smallMultiples.axisRoom}")
    const axis = { min: ticks.low - margin, max: ticks.high + margin }
    const last = periods.length - 1
    const tiers = Math.min(rules.rows, Math.ceil(categories.length / rules.widest))
    const across = Math.ceil(categories.length / tiers)
    const panels: readonly Panel[] = categories.map((_, at) => ({
      key: keys[at]!,
      row: Math.floor(at / across),
      col: 1 + (at % across) * 2,
      at,
    }))
    const lowest = (col: number) => Math.max(...panels.filter((panel) => panel.col === col).map(({ row }) => row))
    const gap = { fr: "{layout.region.smallMultiples.gapShare}" } as const
    const panel = { fr: "{layout.region.smallMultiples.plotShare}" } as const
    const columns = [
      gap,
      ...Array.from({ length: across }, (_, at) => (at === across - 1 ? [panel] : [panel, gap])).flat(),
    ]
    const ticksOf = (row: number) =>
      plotOf(
        `Ticks: ${String(row + 1)}`,
        { row: row * rules.tiers + 1, col: 0 },
        1,
        axis,
        [
          kit.part("value-axis", {
            side: "left",
            edge: "far",
            spacing: "inside-edge",
            emphasis: "muted",
            ticks: axisTicks(ticks).flatMap((tick, i) =>
              tiers >= rules.crowded && i % 2 === 1
                ? []
                : [{ ...tick, text: `${tick.text}${suffix}`, key: `Row ${String(row + 1)}: ${tickKey(tick.at)}` }],
            ),
          }),
        ],
        { ...noPadding, r: "{space.150}" },
      )
    const periodsOf = (panel: Panel): LayoutFrame =>
      rowFrame(
        `Periods: ${panel.key}`,
        {
          cell: { row: panel.row * rules.tiers + 2, col: panel.col },
          sizing: { w: "fill", h: "hug" },
          gap: "{space.150}",
          padding: { ...noPadding, t: "{space.100}" },
        },
        [
          kit.part("label", { name: "First", text: periods[0]!, size: "caption", emphasis: "muted", fit: "hug" }),
          kit.part("label", { name: "Last", text: periods[last]!, size: "caption", emphasis: "muted", align: "right" }),
        ],
      )
    return chartFrame(
      "Small multiples",
      "{layout.region.body.w}",
      { title, subtitle, source },
      gridFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "fill" },
          columns,
          rows: Array.from({ length: tiers }, () => ["hug", { fr: 1 }, "hug"] as const).flat(),
        },
        [
          ...Array.from({ length: tiers }, (_, row) => ticksOf(row)),
          ...panels.flatMap((panel) => [
            ...panelOf(kit, panel, categories, keys, ticks, axis, last),
            ...(panel.row === lowest(panel.col) ? [periodsOf(panel)] : []),
          ]),
        ],
      ),
      kit,
      note,
    )
  },
})
