import {
  advise,
  BlockPropertyError,
  choice,
  filled,
  keysOf,
  list,
  names,
  type Property,
  text,
  counts,
} from "../../../tree/index.js"
import type { Child } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { groupChart, groupPlot, groupTicks } from "../../../families/plots/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ usual: 6, most: 8, listed: 64, estimateFields: 3, series: 2, listedSeries: 4 })
const advice = "Shorten the group names or split the estimates into aligned charts with the same value scale."
const nameOf = filled("")
type Interval = readonly [lower: number, upper: number]
type Estimate = readonly [value: number, n: number, interval: Interval | null]
type Group = readonly [name: string, estimates: readonly (Estimate | null)[]]

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
const interval = (value: unknown): value is Interval =>
  Array.isArray(value) && value.length === 2 && value.every(finite)
const estimate = (value: unknown): value is Estimate =>
  Array.isArray(value) &&
  value.length === rules.estimateFields &&
  finite(value[0]) &&
  finite(value[1]) &&
  Number.isSafeInteger(value[1]) &&
  value[1] > 0 &&
  (value[2] === null || interval(value[2]))

const group: Property<Group> = {
  type: "[group name, [[estimate, sample size, [lower, upper] or null] or null, one entry per series]]",
  default: ["", []],
  accepts: (value): value is Group =>
    Array.isArray(value) &&
    value.length === 2 &&
    nameOf.accepts(value[0]) &&
    Array.isArray(value[1]) &&
    value[1].every((point) => point === null || estimate(point)),
}

function checkGroups(groups: readonly Group[], seriesCount: number) {
  if (groups.length === 0) throw new BlockPropertyError("groups", "Give at least one group.")
  if (groups.length < 2)
    advise(
      "groups",
      "block-count",
      "1 group is fewer than the 2 an error bar chart needs for a comparison. Add a group to compare with, or report the estimate and interval in text.",
    )
  if (groups.length > rules.most)
    advise(
      "groups",
      "block-count",
      `${String(groups.length)} groups are more than the ${String(rules.most)} an error bar chart reads well with. Split the estimates into charts with the same value scale.`,
    )
  if (seriesCount > rules.series)
    advise(
      "seriesNames",
      "block-count",
      `${String(seriesCount)} series are more than the ${String(rules.series)} a group reads well with. Show each series in its own chart with the same value scale.`,
    )
  if (new Set(groups.map(([name]) => name)).size !== groups.length)
    throw new BlockPropertyError("groups", "Give each group a different name.")
  for (const [name, estimates] of groups) {
    if (estimates.length !== Math.max(1, seriesCount))
      throw new BlockPropertyError("groups", `Give ${name} one entry per series. Use null for a missing estimate.`)
    if (
      estimates.some(
        (point) => point !== null && point[2] !== null && (point[2][0] > point[0] || point[2][1] < point[0]),
      )
    )
      throw new BlockPropertyError(
        "groups",
        `Give ${name} ordered bounds that contain its estimate, all in the same unit.`,
      )
  }
}

function estimateMarks([value, , bounds]: Estimate, key: string, x: number, kit: Kit): readonly Child[] {
  return [
    ...(bounds === null || bounds[0] === bounds[1]
      ? []
      : [kit.part("whisker", { name: `Interval: ${key}`, orientation: "vertical" }, { plot: { x, y: bounds } })]),
    kit.part(
      "point",
      { name: `Estimate: ${key}`, fill: bounds === null ? "ring" : "solid" },
      { plot: { x, y: value } },
    ),
  ]
}

export const errorBarChart = defineBlock({
  name: "error-bar-chart",
  evidence: ["Estimates with uncertainty or distributions"],
  purpose: "Compare estimates and named uncertainty intervals on a shared scale.",
  guidance:
    "Use one unit and one interval definition and level for all groups. Supply computed bounds and sample sizes. Name the estimate in the subtitle and set sampling to repeated when measurements reuse the same sample. Show paired differences and their own intervals if the claim concerns a change within one sample. Leave a whole entry null for a missing estimate, or just its bounds null for a missing interval. Use up to six groups on a standard slide and eight on a wide slide, including up to two estimates in each group.",
  layout: "plot",
  minimum: ({ groups }) => ({
    w: groups.length > rules.usual ? "{sizing.errorBarChart.minimum.moreGroups.w}" : "{sizing.errorBarChart.minimum.w}",
    h: "{sizing.errorBarChart.minimum.h}",
  }),
  props: {
    title: text("Toledo had the highest mean test score", titleMeaning),
    subtitle: text("Mean final test score by training cohort, Ohio plants, 2025, points", subtitleMeaning),
    groups: list(
      group,
      [
        ["Lima", [[34, 80, [28, 40]]]],
        ["Dayton", [[48, 80, [42, 54]]]],
        ["Akron", [[52, 80, [47, 57]]]],
        ["Canton", [[60, 80, [54, 66]]]],
        ["Findlay", [[62, 80, [57, 67]]]],
        ["Toledo", [[75, 80, [70, 80]]]],
      ],
      rules.listed,
    ),
    seriesNames: {
      ...names([], { min: 0, max: rules.listedSeries }),
      type: `a list of 0 to ${String(rules.listedSeries)} series names in left-to-right order, up to ${String(rules.series)} reading best; leave empty for one estimate per group`,
    },
    intervalMethod: filled(
      "95% confidence intervals",
      'the common kind and level, such as "95% confidence intervals" or "one standard error"',
    ),
    sampling: choice(["independent", "repeated"], "independent"),
    source: sourceProperty,
  },
  variants: [],
  advice,
  build: ({ source, title, subtitle, groups, seriesNames, intervalMethod, sampling }, kit) => {
    checkGroups(groups, seriesNames.length)
    const keys = keysOf(groups.map(([name]) => name))
    const seriesKeys = keysOf(seriesNames)
    const estimates = groups.flatMap(([, points]) => points.flatMap((point) => (point === null ? [] : [point])))
    if (estimates.length === 0)
      throw new BlockPropertyError("groups", "Give at least one estimate to draw the value scale.")
    const ticks = groupTicks(estimates.flatMap(([value, , interval]) => [value, ...(interval ?? [])]))
    const commonN = estimates[0]?.[1]
    const sameN = estimates.every(([, n]) => n === commonN)
    const pairShift = kit.number("{layout.region.errorBarChart.pairShift}")
    const between = Math.max(1, seriesNames.length - 1)
    const groupLabels = groups.map(([name, points], at) => ({
      name,
      key: keys[at]!,
      ...(!sameN && points.some((point) => point !== null)
        ? { sampleSize: `n = ${points.map((point) => (point === null ? "none" : String(point[1]))).join(" / ")}` }
        : {}),
    }))
    const marks = groups.flatMap(([, points], at) =>
      points.flatMap((point, series) => {
        if (point === null) return []
        const seriesKey = seriesKeys[series]
        const key = seriesKey === undefined ? keys[at]! : `${keys[at]!} / ${seriesKey}`
        const x = seriesNames.length > 1 ? at + ((2 * series) / between - 1) * pairShift : at
        return estimateMarks(point, key, x, kit)
      }),
    )
    const plot = groupPlot({ groups: groupLabels, ticks, share: 1, size: "caption", marks }, kit)
    const samples = sampling === "independent" ? "Independent samples" : "Repeated measurements on the same sample"
    const [first, second] = seriesNames
    const key =
      first === undefined
        ? ""
        : second === undefined
          ? `Series: ${first}.`
          : seriesNames.length > rules.series
            ? `In each group from left to right: ${seriesNames.join(", ")}.`
            : `${first} on the left. ${second} on the right.`
    const note = [
      key,
      `Whiskers show ${intervalMethod}.`,
      sameN ? `${samples}, n = ${String(commonN)} per estimate.` : `${samples}.`,
      estimates.some(([, , bounds]) => bounds === null) ? "Open dots mark estimates with unavailable intervals." : "",
    ]
      .filter(Boolean)
      .join(" ")
    return groupChart("Error bar chart", { title, subtitle, source }, plot, note, kit)
  },
})
