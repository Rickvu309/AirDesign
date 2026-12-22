import { advise, BlockPropertyError, names, text, counts } from "../../../tree/index.js"
import { measures } from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { attentionKey, type History, readHistories } from "../../../families/plots/index.js"

const rules = counts({
  fewest: 3,
  most: 8,
  nameLines: 2,
  widest: 4,
  rows: 2,
  trendPeriods: 3,
  periods: 48,
  periodsListed: 96,
})
const inset = { t: "{space.300}", r: "{space.300}", b: "{space.300}", l: "{space.300}" } as const

type Cell = { readonly row: number; readonly col: number }

const acrossFor = (count: number) => (count <= rules.widest ? count : Math.ceil(count / rules.rows))

function tileOf(history: History, periods: readonly string[], cell: Cell, kit: Kit): Child {
  const { key, name, latest, target, misses, better, againstTarget, sincePrevious, trend, reference } = history
  const change = target === undefined ? sincePrevious : againstTarget
  const against = target === undefined ? `vs ${periods.at(-2)!}` : "vs target"
  return kit.part(
    "tile",
    { name: `Tile: ${key}`, surface: "neutral" },
    {
      cell,
      sizing: { w: "fill", h: "fill" },
      layout: { mode: "column", gap: "{space.100}", padding: inset, align: "bottom-left" },
      children: [
        kit.part("label", { name: "Name", text: name, size: "small", lines: rules.nameLines }),
        rowFrame("Figure", { sizing: { w: "fill", h: "hug" }, gap: "{space.150}", align: "center-left" }, [
          latest === undefined
            ? kit.part("label", { name: "Number", text: `No data for ${periods.at(-1)!}`, emphasis: "muted" })
            : kit.part("big-number", { name: "Number", text: latest, size: "small" }),
          ...(misses ? [kit.part("status-mark", { name: "Status", state: "caution" })] : []),
        ]),
        ...(change === undefined
          ? []
          : [
              rowFrame("Change", { sizing: { w: "fill", h: "hug" }, gap: "{space.150}" }, [
                kit.part("delta", {
                  name: "Delta",
                  value: change.size,
                  direction: change.direction,
                  better,
                  mark: "sign",
                  size: "small",
                  emphasis: misses ? "default" : "muted",
                }),
                kit.part("label", { name: "Against", text: against, size: "small", emphasis: "muted" }),
              ]) satisfies LayoutFrame,
            ]),
        ...(trend === undefined
          ? []
          : [kit.part("sparkline", { name: "Trend", points: trend, reference, size: "small" })]),
      ],
    },
  )
}

export const kpiDashboard = defineBlock({
  name: "kpi-dashboard",
  evidence: ["Several headline figures or status measures"],
  purpose: "Give the status of one area at a glance.",
  guidance:
    "Three to eight measures of one objective or area, the most important first and measures that belong together side by side, each a tile with its latest figure, its change and a small chart of its history over the same periods. A measure with a target is compared with it, and a tile that misses its target gets the only mark; with no target a figure is compared with the period before. Set better to down when a lower value is better. Many measures as rows go to sparkline-table; one to four figures to kpi-with-trend.",
  layout: "grid",
  minimum: { w: "{sizing.kpiDashboard.minimum.w}" },
  props: {
    periods: names(
      [
        "Nov 2024",
        "Dec 2024",
        "Jan 2025",
        "Feb 2025",
        "Mar 2025",
        "Apr 2025",
        "May 2025",
        "Jun 2025",
        "Jul 2025",
        "Aug 2025",
        "Sep 2025",
        "Oct 2025",
      ],
      { min: 2, max: rules.periodsListed },
      `different periods, oldest first, the same for every measure; ${String(rules.trendPeriods)} or more read best`,
    ),
    measures: measures(
      [
        {
          name: "Repairs fixed on the first visit",
          unit: "%",
          target: 90,
          values: [86.2, 86.9, 87.4, 86.8, 87.9, 88.3, 87.6, 88.1, 87.2, 86.9, 87.8, 87.1],
        },
        {
          name: "Repairs open past their due date",
          target: 150,
          better: "down",
          values: [131, 138, 146, 152, 160, 171, 178, 186, 193, 199, 207, 214],
        },
        {
          name: "Average time to finish a repair",
          unit: " days",
          target: 10,
          better: "down",
          values: [11.8, 11.5, 11.2, 10.9, 10.6, 10.1, 9.8, 9.6, 9.3, 9.1, 8.8, 8.5],
        },
        {
          name: "Emergencies made safe in a day",
          unit: "%",
          target: 98,
          values: [97.6, 98.1, 98.4, 98.2, 98.7, 98.9, 98.5, 99.0, 98.8, 99.1, 98.9, 99.2],
        },
        {
          name: "Tenants satisfied with their repair",
          unit: "%",
          target: 85,
          values: [83.9, 84.4, 84.1, 85.0, 85.6, 85.2, 86.1, 86.4, 86.0, 86.8, 87.1, 87.4],
        },
        {
          name: "Calls answered within two minutes",
          unit: "%",
          target: 80,
          values: [74.2, 75.8, 76.1, 77.4, 78.9, 79.6, 80.3, 81.2, 81.0, 82.4, 82.9, 83.6],
        },
      ],
      false,
    ),
    asOf: text(
      "7 Nov 2025",
      'the date the figures were taken, such as "7 Nov 2025", or "" when the last period says it',
    ),
  },
  variants: [],
  advice:
    "Keep the tiles that need attention and put every measure as a row in a sparkline table, or split the measures by objective across two slides.",
  build: ({ periods, measures: given, asOf }, kit) => {
    if (given.length === 0) throw new BlockPropertyError("measures", "kpi-dashboard: give at least one measure.")
    if (given.length < rules.fewest)
      advise(
        "measures",
        "block-count",
        `${String(given.length)} ${given.length === 1 ? "measure makes" : "measures make"} a thin dashboard; it reads best with ${String(rules.fewest)} to ${String(rules.most)}. One or two figures with history go to kpi-with-trend, and without history to kpi.`,
      )
    if (given.length > rules.most)
      advise(
        "measures",
        "block-count",
        `${String(given.length)} measures are more than the ${String(rules.most)} a dashboard reads well with. Keep those that need attention and list every measure as a row in a sparkline table, or split them by objective across two slides.`,
      )
    if (periods.length < rules.trendPeriods)
      advise(
        "periods",
        "block-count",
        `2 periods are too few for a trend, so the tiles show figures only; a trend takes ${String(rules.trendPeriods)} or more. Add earlier periods, or show the change in the kpi block.`,
      )
    if (periods.length > rules.periods)
      advise(
        "periods",
        "block-count",
        `${String(periods.length)} periods are more than the ${String(rules.periods)} a small trend reads well with. Keep the recent ones, or group them into longer periods.`,
      )
    const histories = readHistories("kpi-dashboard", periods, given, {
      drawTarget: true,
      headroom: kit.number("{layout.region.measureHistory.headroomShare}"),
    })
    const across = acrossFor(given.length)
    const down = Math.ceil(given.length / across)
    return columnFrame(
      "KPI dashboard",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        gridFrame(
          "Tiles",
          {
            sizing: { w: "fill", h: "hug" },
            columns: Array.from({ length: across }, () => ({ fr: 1 })),
            rows: Array.from({ length: down }, () => "hug" as const),
            gap: "{gap.group}",
          },
          histories.map((history, at) =>
            tileOf(history, periods, { row: Math.floor(at / across), col: at % across }, kit),
          ),
        ),
        attentionKey(
          histories,
          `Figures for ${periods.at(-1)!}${asOf.trim() === "" ? "" : `, as of ${asOf.trim()}`}${histories.some(({ trend }) => trend !== undefined) ? `; trends since ${periods[0]!}, each on its own scale, with the target in grey` : ""}.`,
          kit,
        ),
      ],
    )
  },
})
