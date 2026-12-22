import {
  advise,
  BlockPropertyError,
  type Emphasis,
  names,
  type Series,
  series,
  text,
  keysOf,
  counts,
} from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type Child, gridFrame, noPadding, originBox, plotFrame, rowFrame } from "../../../tree/index.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = {
  ...counts({ fewest: 3, most: 20, lit: 4, listed: 64, periods: 12, listedPeriods: 36 }),
  half: fixedFacts.half,
}
const column = counts({ startName: 0, startRank: 1, plot: 2, endRank: 3, endName: 4 })
type Column = (typeof column)[keyof typeof column]
const tied = "="

type Placed = { readonly row: number; readonly rank: number; readonly tie: boolean }

function placesIn(given: readonly Series[], period: number): ReadonlyMap<number, Placed> {
  const ranked = given
    .flatMap(([name, ranks], at) => (ranks[period] === null ? [] : [{ at, name, rank: ranks[period]! }]))
    .toSorted((a, b) => a.rank - b.rank || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return new Map(
    ranked.map(({ at, rank }, row) => [
      at,
      { row: row + 1, rank, tie: ranked.filter((other) => other.rank === rank).length > 1 },
    ]),
  )
}

const rankText = ({ rank, tie }: Placed) => `${tie ? tied : ""}${String(rank)}`

function readRows(periods: readonly string[], given: readonly Series[], focus: readonly string[]) {
  if (periods.length < 2)
    throw new BlockPropertyError("periods", "bump-chart: give at least two periods; one is a ranking (ranked list).")
  if (given.length < 2)
    throw new BlockPropertyError("rows", "bump-chart: give at least two items; one has no order to change.")
  if (periods.length < rules.fewest)
    advise(
      "periods",
      "block-count",
      `2 periods are fewer than the ${String(rules.fewest)} a bump chart reads well with. Show them in a slope block.`,
    )
  if (periods.length > rules.periods)
    advise(
      "periods",
      "block-count",
      `${String(periods.length)} periods are more than the ${String(rules.periods)} a bump chart reads well with. Keep the periods where the order changes.`,
    )
  if (given.length < rules.fewest)
    advise(
      "rows",
      "block-count",
      `2 items are fewer than the ${String(rules.fewest)} a bump chart reads well with, because they only swap places. Say the change in the title or use the slope block.`,
    )
  if (given.length > rules.most)
    advise(
      "rows",
      "block-count",
      `${String(given.length)} items are more than the ${String(rules.most)} a bump chart reads well with. Cut to the top ranks the message needs.`,
    )
  if (focus.length > rules.lit)
    advise(
      "focus",
      "block-count",
      `${String(focus.length)} coloured items are more than the ${String(rules.lit)} that stand out. Name only the items the title is about.`,
    )
  const wrong = given.find(([, ranks]) => ranks.length !== periods.length)
  if (wrong !== undefined)
    throw new BlockPropertyError(
      "rows",
      `bump-chart: give ${JSON.stringify(wrong[0])} one rank per period, ${String(periods.length)} ranks, null where it was not ranked`,
    )
  if (given.some(([, ranks]) => ranks.some((rank) => rank !== null && (!Number.isInteger(rank) || rank < 1))))
    throw new BlockPropertyError(
      "rows",
      "bump-chart: a rank is a whole number from 1; for values over time use the line block.",
    )
  const unranked = given.find(([, ranks]) => ranks.every((rank) => rank === null))
  if (unranked !== undefined)
    throw new BlockPropertyError(
      "rows",
      `bump-chart: give ${JSON.stringify(unranked[0])} a rank in at least one period, or leave it out`,
    )
  const unknown = focus.find((name) => !given.some(([each]) => each === name))
  if (unknown !== undefined)
    throw new BlockPropertyError("focus", `bump-chart: focus names ${JSON.stringify(unknown)}, which is not an item`)
  return given
}

function holder(
  name: string,
  row: number,
  col: number,
  align: "center-left" | "center-right",
  children: readonly Child[],
): Child {
  return rowFrame(
    name,
    {
      cell: { row, col },
      box: originBox(0, "{sizing.row.dense}"),
      sizing: { w: "fill", h: "fixed" },
      padding: { ...noPadding, ...(col < column.plot ? { r: "{space.150}" } : { l: "{space.150}" }) },
      align,
    },
    children,
  )
}

export const bumpChart = defineBlock({
  name: "bump-chart",
  evidence: ["Two checkpoints or ranks over time"],
  purpose: "Show how an order changed over time.",
  guidance:
    "Give each item its rank in three or more periods, rank 1 the highest, null where it was not ranked; equal ranks read =3 and sit on neighbouring rows. Name in focus the items the title is about; the rest are grey. Values over time go to the line block, two periods to the slope block, one ranking to the ranked list.",
  layout: "plot",
  minimum: { w: "{sizing.bumpChart.minimum.w}" },
  props: {
    title: text("The app is now customers' first choice, up from fourth in 2021", titleMeaning),
    subtitle: text("Rank of each channel by number of first contacts, 2021 to 2025", subtitleMeaning),
    periods: {
      ...names(["2021", "2022", "2023", "2024", "2025"], { min: 1, max: rules.listedPeriods }),
      type: `a list of 2 to ${String(rules.listedPeriods)} periods, ${String(rules.fewest)} to ${String(rules.periods)} reading best, oldest first`,
    },
    rows: series(
      [
        ["App", [4, 3, 2, 1, 1]],
        ["Website", [2, 1, 1, 2, 2]],
        ["Phone", [1, 2, 3, 3, 3]],
        ["Branch", [3, 4, 4, 5, 6]],
        ["Chat", [6, 6, 5, 4, 4]],
        ["Email", [5, 5, 6, 6, 5]],
        ["Post", [7, 7, 7, 7, 7]],
      ],
      { min: 1, max: rules.listed },
      "a list of [item, ranks] with one rank per period, 1 the highest, null where the item was not ranked",
    ),
    focus: {
      ...names(["App"], { min: 0, max: rules.listed }),
      type: `a list of names of the items the title is about, drawn in colour, up to ${String(rules.lit)} reading best`,
    },
    note: text("", 'text under the chart, such as "Chat: not offered before 2022"'),
    source: sourceProperty,
  },
  variants: [],
  advice: "Cut to the top ranks the message needs.",
  build: ({ source, title, subtitle, periods, rows: given, focus, note }, kit) => {
    const items = readRows(periods, given, focus)
    const keys = keysOf(items.map(([name]) => name))
    const places = periods.map((_, period) => placesIn(items, period))
    const rows = Math.max(...places.map((placed) => placed.size))
    const last = periods.length - 1
    const every = Math.ceil(periods.length / rules.periods)
    const lightOf = (name: string): Emphasis =>
      focus.length === 0 ? "default" : focus.includes(name) ? "emphasised" : "muted"
    const byLight = (a: Series, b: Series) => Number(lightOf(a[0]) !== "muted") - Number(lightOf(b[0]) !== "muted")
    const lines = items.toSorted(byLight).flatMap((item): readonly Child[] => {
      const at = items.indexOf(item)
      const track = places.map((placed, period) => {
        const spot = placed.get(at)
        return spot === undefined ? null : ([period / last, (spot.row - rules.half) / rows] as const)
      })
      return [
        kit.part(
          "line",
          { name: `Line: ${keys[at]!}`, emphasis: lightOf(item[0]), points: track },
          { plot: { x: [0, last], y: [rules.half, rows + rules.half] } },
        ),
      ]
    })
    const points = items.flatMap(([name], at) =>
      places.flatMap((placed, period): readonly Child[] => {
        const spot = placed.get(at)
        return spot === undefined
          ? []
          : [
              kit.part(
                "point",
                { name: `Point: ${keys[at]!} ${periods[period]!}`, emphasis: lightOf(name) },
                { plot: { x: period, y: rows + 1 - spot.row } },
              ),
            ]
      }),
    )
    const endOf = (period: number, col: Column): readonly Child[] => {
      const placed = places[period]!
      return items.flatMap(([name], at) => {
        const spot = placed.get(at)
        if (spot === undefined) return []
        const side = col < column.plot ? "Start" : "End"
        const naming = col === column.startName || col === column.endName
        return [
          holder(
            `${side} ${naming ? "name" : "rank"}: ${keys[at]!}`,
            spot.row,
            col,
            col < column.plot ? "center-right" : "center-left",
            [
              kit.part("label", {
                name: naming ? "Name" : "Rank",
                text: naming ? name : rankText(spot),
                size: "caption",
                emphasis: naming ? (lightOf(name) === "muted" ? "muted" : "default") : "muted",
                fit: "hug",
              }),
            ],
          ),
        ]
      })
    }
    return chartFrame(
      "Bump chart",
      "{layout.region.stack.w}",
      { title, subtitle, source },
      gridFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "hug" },
          columns: ["hug", "hug", { fr: 1 }, "hug", "hug"],
          rows: [null, ...Array.from({ length: rows }, () => null)].map(() => "hug" as const),
        },
        [
          holder("Periods", 0, 0, "center-right", []),
          ...endOf(0, column.startName),
          ...endOf(0, column.startRank),
          ...endOf(last, column.endRank),
          ...endOf(last, column.endName),
          plotFrame(
            "Ranks",
            {
              cell: { row: 0, col: column.plot, rowSpan: rows + 1 },
              sizing: { w: "fill", h: "fill" },
              x: { kind: "linear", min: 0, max: last },
              y: { kind: "linear", min: rules.half, max: rows + 1 + rules.half },
            },
            [
              kit.part(
                "time-axis",
                { name: "Time axis", mode: "plot" },
                {
                  children: keysOf(periods).flatMap((key, at) =>
                    at === 0 || (at >= every && (last - at) % every === 0)
                      ? [
                          kit.part(
                            "label",
                            {
                              name: `Period: ${key}`,
                              text: periods[at]!,
                              emphasis: "muted",
                              size: "caption",
                              fit: "hug",
                            },
                            { plot: { x: at, y: rows + 1, align: "center-center" } },
                          ),
                        ]
                      : [],
                  ),
                },
              ),
              ...lines,
              ...points,
            ],
          ) satisfies Child,
        ],
      ),
      kit,
      note,
    )
  },
})
