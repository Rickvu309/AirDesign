import {
  advise,
  BlockPropertyError,
  choice,
  filled,
  keysOf,
  list,
  type Property,
  text,
  counts,
} from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import type { Child } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { groupChart, groupPlot, groupTicks } from "../../../families/plots/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ most: 8, listed: 64, groupFields: 3, summaryFields: 5, outliers: 7, baseGroups: 4 })
const minimumWidths = [
  "{sizing.boxPlot.minimum.w}",
  "{sizing.boxPlot.minimum.groups5.w}",
  "{sizing.boxPlot.minimum.groups6.w}",
  "{sizing.boxPlot.minimum.groups7.w}",
  "{sizing.boxPlot.minimum.groups8.w}",
] as const
const advice = "Shorten the group names or split the groups into aligned small multiples with the same value scale."
const methods = ["fences", "extrema"] as const
const half = 1 / 2
const nameOf = filled("")
type Summary = readonly [low: number, lowerQuartile: number, median: number, upperQuartile: number, high: number]
type Group = readonly [name: string, summary: Summary | null, outliers: readonly number[]]

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
const group: Property<Group> = {
  type: "[name, [lower whisker, lower quartile, median, upper quartile, upper whisker] or null, outlier values]",
  default: ["", null, []],
  accepts: (value): value is Group =>
    Array.isArray(value) &&
    value.length === rules.groupFields &&
    nameOf.accepts(value[0]) &&
    (value[1] === null ||
      (Array.isArray(value[1]) && value[1].length === rules.summaryFields && value[1].every(finite))) &&
    Array.isArray(value[2]) &&
    value[2].every(finite),
}

function checkGroups(groups: readonly Group[], whiskers: (typeof methods)[number]) {
  if (groups.length === 0) throw new BlockPropertyError("groups", "Give at least one group.")
  if (groups.length < 2)
    advise(
      "groups",
      "block-count",
      "1 group is fewer than the 2 a box plot needs for a comparison. Add a group to compare with, or report the one distribution in text.",
    )
  if (groups.length > rules.most)
    advise(
      "groups",
      "block-count",
      `${String(groups.length)} groups are more than the ${String(rules.most)} a box plot reads well with. Split them into aligned small multiples with the same value scale.`,
    )
  const [crowded, , scattered] = groups.reduce((most, each) => (each[2].length > most[2].length ? each : most))
  if (scattered.length > rules.outliers)
    advise(
      "groups",
      "block-count",
      `${crowded} has ${String(scattered.length)} outliers, more than the ${String(rules.outliers)} a group reads well with. Show its tails in a histogram.`,
    )
  if (new Set(groups.map(([name]) => name)).size !== groups.length)
    throw new BlockPropertyError("groups", "Give each distribution a different group name.")
  for (const [name, summary, outliers] of groups) {
    if (summary === null && outliers.length === 0) continue
    if (summary !== null) {
      const [low, q1, median, q3, high] = summary
      const reach = (q3 - q1) * fixedFacts.boxPlotFence
      const ordered = low <= q1 && q1 <= median && median <= q3 && q3 <= high
      const consistent =
        whiskers === "extrema"
          ? outliers.length === 0
          : low >= q1 - reach &&
            high <= q3 + reach &&
            outliers.every((value) => value < q1 - reach || value > q3 + reach)
      if (ordered && consistent) continue
    }
    throw new BlockPropertyError(
      "groups",
      `Recompute the summary for ${name} from its observations using the selected whisker method, or use a range chart for endpoints.`,
    )
  }
}

function boxMarks([, summary, outliers]: Group, key: string, x: number, baseline: number, kit: Kit): readonly Child[] {
  if (summary === null)
    return [
      kit.part(
        "label",
        { name: `Missing: ${key}`, text: "No data", size: "caption", emphasis: "muted", fit: "hug", side: "above" },
        { plot: { x, y: baseline } },
      ),
    ]
  const [low, q1, median, q3, high] = summary
  const whisker = (name: string, caps: "start" | "end", y: readonly [number, number]) =>
    kit.part("whisker", { name: `${name} whisker: ${key}`, orientation: "vertical", caps }, { plot: { x, y } })
  const edge = median === q1 || median === q3
  const medianReach = kit.number("{layout.region.boxPlot.edgeMedianReach}")
  const outlierReach = kit.number("{layout.region.boxPlot.outlierReach}")
  return [
    ...(low === q1 ? [] : [whisker("Lower", "end", [low, q1])]),
    ...(q3 === high ? [] : [whisker("Upper", "start", [q3, high])]),
    ...(q1 === q3
      ? []
      : [
          kit.part(
            "range-bar",
            { name: `Box: ${key}`, mark: "box" },
            { plot: { x, y: [q1, q3] }, sizing: { w: "fill", h: "fill" } },
          ),
        ]),
    edge
      ? kit.part(
          "reference-line",
          { name: `Median: ${key}`, orientation: "horizontal", emphasis: "emphasised" },
          { plot: { x: q1 === q3 ? x : [x - medianReach, x + medianReach], y: median } },
        )
      : kit.part("gridline", { name: `Median: ${key}`, tone: "gap" }, { plot: { x, y: median } }),
    ...outliers
      .toSorted((a, b) => a - b)
      .map((y, at) =>
        kit.part(
          "point",
          { name: `Outlier: ${key} ${String(at + 1)}`, fill: "ring" },
          {
            plot: {
              x: outliers.length === 1 ? x : x + (at / (outliers.length - 1) - half) * outlierReach * 2,
              y,
            },
          },
        ),
      ),
  ]
}

export const boxPlot = defineBlock({
  name: "box-plot",
  evidence: ["Estimates with uncertainty or distributions"],
  purpose: "Compare medians, quartiles and outliers across distributions on one scale.",
  guidance:
    "Use the same units and quartile calculation for every group. With fences, give the outermost observations within 1.5 box heights of the quartiles as whisker endpoints and list observations beyond those fences as outlier points. With extrema, give the minimum and maximum and leave outliers empty. For missing quartiles give null for the summary and no outliers. Use up to eight groups and allow 165 pixels per group plus 160 for the scale and edges.",
  layout: "plot",
  minimum: ({ groups }) => ({
    w: minimumWidths[Math.min(minimumWidths.length - 1, Math.max(0, groups.length - rules.baseGroups))]!,
    h: "{sizing.boxPlot.minimum.h}",
  }),
  props: {
    title: text("Laser weld cycle times vary the least", titleMeaning),
    subtitle: text("Weld cycle time by process, Dayton plant, April to June 2025, seconds", subtitleMeaning),
    groups: list(
      group,
      [
        ["Laser", [13, 15, 16, 17, 19], []],
        ["Ultrasonic", [8, 12, 17, 20, 29], [35]],
        ["Resistance", [5, 11, 15, 20, 29], [35]],
        ["Tungsten arc", [9, 16, 22, 27, 35], [46]],
      ],
      rules.listed,
    ),
    whiskers: choice(methods, "fences"),
    source: sourceProperty,
  },
  variants: [],
  advice,
  build: ({ source, title, subtitle, groups, whiskers }, kit) => {
    checkGroups(groups, whiskers)
    const names = groups.map(([name]) => name)
    const keys = keysOf(names)
    const ticks = groupTicks(groups.flatMap(([, summary, outliers]) => [...(summary ?? []), ...outliers]))
    const plot = groupPlot(
      {
        groups: names.map((name, at) => ({ name, key: keys[at]! })),
        ticks,
        share: "{chart.barShare}",
        size: "minor",
        marks: groups.flatMap((group, at) => boxMarks(group, keys[at]!, at, ticks.low, kit)),
      },
      kit,
    )
    const method =
      whiskers === "fences"
        ? "Whiskers reach the farthest values within 1.5 box heights of the box edges. Dots show outliers."
        : "Whiskers reach the minimum and maximum."
    const note = `Boxes show the middle half and lines mark medians. ${method}`
    return groupChart("Box plot", { title, subtitle, source }, plot, note, kit)
  },
})
