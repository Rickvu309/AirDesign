import {
  advise,
  type AreaPoint,
  BlockPropertyError,
  choice,
  list,
  names,
  type Property,
  series,
  text,
  whole,
  counts,
} from "../../../tree/index.js"
import type { Child, LayoutFrame } from "../../../tree/index.js"
import { niceTicks } from "../../../tree/index.js"
import { rampFill, rampSteps } from "../../../tree/index.js"
import {
  chartFrame,
  chartTimeAxis,
  plotLabelHeight,
  subtitleMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({
  history: 40,
  historyListed: 96,
  horizons: 24,
  horizonsListed: 48,
  leastHorizons: 2,
  leastLevels: 2,
  levels: 4,
  bandFields: 3,
})
const coverage = whole(90, 90)
const bandRamp = (count: number, index: number) => rampFill("sequential", rampSteps[count - index - 1]!)
const padding = { t: 0, r: 0, b: 0, l: 0 } as const
type Values = readonly (number | null)[]
type Band = readonly [coverage: string, lower: Values, upper: Values]

const track = series([], { min: 1, max: 1 })
const isTrack = (value: unknown): value is Values => track.accepts([["Bounds", value]])
const band: Property<Band> = {
  type: "[coverage as text from 1 to 90, lower values, upper values], one value per horizon and null for missing bounds",
  default: [String(coverage.default), [], []],
  accepts: (value): value is Band =>
    Array.isArray(value) &&
    value.length === rules.bandFields &&
    typeof value[0] === "string" &&
    /^[1-9]\d?$/u.test(value[0]) &&
    coverage.accepts(Number(value[0])) &&
    isTrack(value[1]) &&
    isTrack(value[2]),
}

export const fanChart = defineBlock({
  name: "fan-chart",
  evidence: ["A forecast and its uncertainty"],
  purpose: "Show a projection and the range of future outcomes it allows for.",
  guidance:
    "Use consecutive, equally spaced periods with at least two forecast horizons. Give 2 to 4 nested prediction bands up to 90%, with a lower and upper value per horizon. Use an error bar for one horizon, additional panels for more than 24, and scenario comparison for discrete scenarios.",
  layout: "plot",
  minimum: (_props, form) => ({
    w: "{sizing.fanChart.minimum.w}",
    h: form === "legend" ? "{sizing.fanChart.minimum.h}" : "{sizing.fanChart.directMinimum.h}",
  }),
  props: {
    title: text("The median forecast puts April demand at 51 GWh", titleMeaning),
    subtitle: text(
      "Monthly data centre electricity demand, North district, Jan 2026 to Apr 2027, GWh",
      subtitleMeaning,
    ),
    periods: names(
      ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"],
      { min: 2, max: rules.historyListed },
      `observed periods in time order, up to ${String(rules.history)} reading best`,
    ),
    horizons: names(
      ["Nov", "Dec", "Jan", "Feb", "Mar", "Apr"],
      { min: 1, max: rules.horizonsListed },
      `forecast horizons in time order, ${String(rules.leastHorizons)} to ${String(rules.horizons)} reading best; use an error bar for one horizon or additional panels above ${String(rules.horizons)}`,
    ),
    history: series([["Metered demand", [40, 39, 41, 40, 42, 43, 42, 44, 43, 45]]], { min: 1, max: 1 }),
    projection: series(
      [["Median", [46, 47, 48, 49, 50, 51]]],
      { min: 1, max: 1 },
      "one [centre statistic, values] series, with a value per horizon",
    ),
    bands: list<Band>(
      band,
      [
        ["30", [44, 44, 44, 44, 44, 44], [49, 51, 53, 55, 57, 59]],
        ["60", [42, 41, 40, 39, 38, 37], [51, 54, 57, 60, 63, 66]],
        ["90", [39, 37, 35, 33, 31, 29], [54, 58, 62, 66, 70, 74]],
      ],
      rampSteps.length,
    ),
    central: choice(["show", "hide"], "show"),
    note: text("", "forecast assumptions or the reason for any missing observation or bound"),
    source: sourceProperty,
  },
  variants: [],
  forms: ["default", "legend"],
  build: ({ source, title, subtitle, periods, horizons, history, projection, bands, central, note }, kit, form) => {
    const [, observed] = history[0]!
    const [statistic, forecast] = projection[0]!
    const origin = observed.at(-1)
    if (observed.length !== periods.length || origin == null)
      throw new BlockPropertyError(
        "history",
        "fan-chart: give one value per observed period, including the last observation.",
      )
    if (forecast.length !== horizons.length || forecast.every((value) => value === null))
      throw new BlockPropertyError(
        "projection",
        "fan-chart: give one projection value per horizon, with at least one known value.",
      )
    const nested = bands.toSorted(([a], [b]) => Number(a) - Number(b))
    if (
      nested.length === 0 ||
      new Set(nested.map(([coverage]) => coverage)).size !== nested.length ||
      nested.some(([, lower, upper]) => lower.length !== horizons.length || upper.length !== horizons.length)
    )
      throw new BlockPropertyError(
        "bands",
        "fan-chart: give at least one prediction level, each level once, and one pair of bounds per horizon. Use scenario comparison for discrete scenarios.",
      )
    if (periods.length > rules.history)
      advise(
        "periods",
        "block-count",
        `${String(periods.length)} observed periods are more than the ${String(rules.history)} a fan chart reads well with. Keep the recent history the forecast builds on, or group it into longer periods.`,
      )
    if (horizons.length < rules.leastHorizons)
      advise(
        "horizons",
        "block-count",
        "1 forecast horizon shows no fan; it reads best with 2 or more. Use an error bar for one horizon.",
      )
    if (horizons.length > rules.horizons)
      advise(
        "horizons",
        "block-count",
        `${String(horizons.length)} forecast horizons are more than the ${String(rules.horizons)} a fan chart reads well with. Split the forecast into panels.`,
      )
    if (nested.length < rules.leastLevels || nested.length > rules.levels)
      advise(
        "bands",
        "block-count",
        `${String(nested.length)} prediction ${nested.length === 1 ? "level is" : "levels are"} outside the ${String(rules.leastLevels)} to ${String(rules.levels)} a fan reads best with. Give a narrow, a middle and a wide level, such as 30, 60 and 90.`,
      )
    const widest = nested.at(-1)![0]
    if (Number(widest) !== coverage.default)
      advise(
        "bands",
        "block-form",
        `the widest level covers ${widest}%, and a fan reads best when it reaches ${String(coverage.default)}%. Add the ${String(coverage.default)}% level so the reader sees the likely extremes.`,
      )

    const pairs = nested.map(([, lower, upper]) =>
      lower.map((lo, i) => {
        const hi = upper[i]
        if (lo === null || hi == null) return null
        return { lo, hi }
      }),
    )
    for (const [i, centre] of forecast.entries()) {
      let inner = centre === null ? null : { lo: centre, hi: centre }
      for (const pair of pairs) {
        const outer = pair[i]
        if (outer == null) continue
        if (outer.lo > outer.hi || (inner !== null && (outer.lo > inner.lo || outer.hi < inner.hi)))
          throw new BlockPropertyError(
            "bands",
            "fan-chart: nest the bounds around the central projection. Use scenario comparison for discrete scenarios.",
          )
        inner = outer
      }
    }
    if (
      note.trim() === "" &&
      (observed.includes(null) || forecast.includes(null) || pairs.some((pair) => pair.includes(null)))
    )
      advise(
        "note",
        "block-form",
        "the history or forecast has gaps, and nothing says why. Give the reason for the missing values in note.",
      )

    const allValues = [
      ...observed,
      ...forecast,
      ...pairs.flatMap((pair) => pair.flatMap((span) => (span === null ? [] : [span.lo, span.hi]))),
    ].flatMap((value) => (value === null ? [] : [value]))
    const ticks = niceTicks(allValues, false)
    const boundary = periods.length - 1
    const last = boundary + horizons.length
    const down = (value: number) => (ticks.high - value) / (ticks.high - ticks.low)
    const apex: AreaPoint = [boundary / last, down(origin), down(origin)]
    const strips = pairs.flatMap((pair, i): readonly Child[] => {
      const coverage = nested[i]![0]
      const area = (
        name: string,
        span: (lo: number, hi: number, index: number) => readonly [number, number] | null,
      ) => {
        const points = pair.map((bounds, index): AreaPoint | null => {
          if (bounds === null) return null
          const extent = span(bounds.lo, bounds.hi, index)
          if (extent === null) return null
          const [lo, hi] = extent
          return [(boundary + index + 1) / last, down(hi), down(lo)]
        })
        return points.every((point) => point === null)
          ? []
          : [kit.part("area", { name, ramp: bandRamp(nested.length, i), points: [apex, ...points] })]
      }
      const inner = pairs[i - 1]
      if (inner === undefined) return area(`Band: ${coverage}%`, (lo, hi) => [lo, hi])
      return [
        ...area(`Upper band: ${coverage}%`, (lo, hi, index) => [inner[index]?.hi ?? lo, hi]),
        ...area(`Lower band: ${coverage}%`, (lo, _hi, index) => (inner[index] == null ? null : [lo, inner[index].lo])),
      ]
    })
    const labelRoom = kit.number("{layout.region.fanChart.bandLabelRoom}")
    const lastForecast = central === "show" ? forecast.at(-1) : null
    const caps = pairs.map((pair, at) => {
      const bounds = pair.at(-1)
      const inner = pairs[at - 1]?.at(-1)
      if (bounds == null || (at > 0 && inner == null)) return null
      let lo = inner?.hi ?? bounds.lo
      let hi = bounds.hi
      if (at === 0 && lastForecast != null) {
        if (hi - lastForecast >= lastForecast - lo) lo = lastForecast
        else hi = lastForecast
      }
      return {
        y: (lo + hi) / 2,
        thickness: hi - lo,
      }
    })
    const { key, labels } = kit.legendNames(
      nested.map(([coverage], at) => ({
        part: "area",
        words: `${coverage}% band`,
        props: {
          ramp: bandRamp(nested.length, at),
          points: [
            [0, 0, 1],
            [1, 0, 1],
          ],
        },
      })),
      form === "legend"
        ? []
        : [
            caps.flatMap((cap, at) => {
              if (cap === null || cap.thickness <= 0) return []
              const before = caps[at - 1]
              const after = caps[at + 1]
              const space = Math.min(
                before == null ? Infinity : cap.y - before.y,
                after == null ? Infinity : after.y - cap.y,
              )
              return [
                {
                  place: { plot: { x: last, y: cap.y } },
                  w: labelRoom,
                  h: (space / (ticks.high - ticks.low)) * plotLabelHeight(kit),
                  side: "right",
                },
              ]
            }),
          ],
    )
    const plot: LayoutFrame = {
      type: "frame",
      name: "Plot",
      props: {
        sizing: { w: "fill", h: "fill" },
        layout: {
          mode: "plot",
          x: { kind: "linear", min: 0, max: last },
          y: { kind: "linear", min: ticks.low, max: ticks.high },
          padding: key === undefined ? { ...padding, r: labelRoom } : padding,
        },
      },
      children: [
        kit.part("value-axis", { ticks: ticks.at.map((at, i) => ({ at, text: ticks.printed[i]! })), gridlines: "all" }),
        chartTimeAxis([...periods, ...horizons], ticks.low, kit),
        ...strips,
        kit.part("reference-line", { name: "Forecast boundary", orientation: "vertical" }, { plot: { x: boundary } }),
        kit.part(
          "label",
          {
            name: "Forecast starts",
            text: `Forecast from ${horizons[0]!}`,
            size: "caption",
            side: "above",
            fit: "hug",
          },
          { plot: { x: boundary, y: ticks.high } },
        ),
        kit.part("line", {
          name: "Observed history",
          emphasis: "emphasised",
          points: observed.map((value, i) => (value === null ? null : [i / last, down(value)])),
        }),
        ...(central === "hide"
          ? []
          : [
              kit.part("line", {
                name: "Central projection",
                on: nested.length >= rules.levels ? "emphasis" : "columns",
                points: [
                  [apex[0], apex[1]],
                  ...forecast.map((value, i) => (value === null ? null : [(boundary + i + 1) / last, down(value)])),
                ],
              }),
            ]),
        ...labels,
      ],
    }
    const centreNote =
      central === "show"
        ? `Centre line shows the ${statistic.toLocaleLowerCase("en")}`
        : `Central band contains the ${statistic.toLocaleLowerCase("en")}`
    return chartFrame(
      "Fan chart",
      "{layout.region.body.w}",
      { title, subtitle, source },
      plot,
      kit,
      [centreNote, `Outcomes can fall outside the ${widest}% prediction band`, note]
        .filter((line) => line !== "")
        .map((line) => line.replace(/\.$/u, ""))
        .join(". "),
      key,
    )
  },
  advice: "Use short time labels and split a longer forecast into panels.",
})
