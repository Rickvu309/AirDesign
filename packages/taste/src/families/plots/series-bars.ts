import { advise, BlockPropertyError, counts, keysOf, names, series, type Series } from "../../tree/index.js"
import { type LayoutFrame, type PartNode, plotFrame } from "../../tree/index.js"
import { fixedFacts } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import type { LegendAnchor } from "../../parts/index.js"
import { rampFill, rampSteps, isStrong } from "../../tree/index.js"
import { digitsOf, shown, plotLabelHeight, valueScale, zeroAxis } from "../charts/index.js"

const rules = counts({ leastSeries: 2, fewest: 2, most: 8, listed: 24 })
export const seriesCategories = names(
  ["North", "Central", "South"],
  { min: 1, max: rules.listed },
  `category names in display order, ${String(rules.fewest)} to ${String(rules.most)} reading best`,
)
export const barSeries = series(
  [
    ["Actual", [28, 18, 14]],
    ["Plan", [21, 20, 13]],
  ],
  { min: 1, max: 4 },
  "[series name, [values]] pairs, 2 to 4 reading best, one value per category, or null if unavailable",
)
const half = 1 / 2
const [lightest, light, , dark, darkest] = rampSteps
const ramps = [dark, light, darkest, lightest].map((step) => rampFill("sequential", step))

type Input = {
  readonly categories: readonly string[]
  readonly series: readonly Series[]
  readonly suffix: string
  readonly orientation: "vertical" | "horizontal"
  readonly mode: "grouped" | "stacked" | "100%"
  readonly groupShare: number
  readonly gapShare: number
  readonly labelledShare?: number
  readonly preferredPlot?: {
    readonly width: number
    readonly minMarkWidth: number
  }
}

type Widths = { readonly namesWidth: number; readonly valuesWidth: number; readonly namesRoom: number }

const stackTotalText =
  (mode: Input["mode"], digits: number, suffix: string) => (total: number, incomplete: boolean) => {
    if (incomplete) return "Incomplete"
    if (mode === "100%") return total > 0 ? "100%" : "No total"
    return shown(total, digits, suffix)
  }

export function seriesBarWidths(
  {
    categories,
    series,
    suffix,
    orientation,
    mode,
  }: Pick<Input, "categories" | "series" | "suffix" | "orientation" | "mode">,
  kit: Kit,
  maxNameWidth: number,
): Widths {
  const vertical = orientation === "vertical"
  const stacked = mode !== "grouped"
  if (vertical) return { namesWidth: 0, valuesWidth: 0, namesRoom: 0 }
  const digits = digitsOf(series.flatMap(([, values]) => values))
  const labelWidth = (text: string) => kit.labelSize(text).w
  const totalText = stackTotalText(mode, digits, suffix)
  const rows = categories.map((_, at) => series.map(([, values]) => values[at] ?? null))
  const namesWidth = Math.min(maxNameWidth, Math.max(...categories.map(labelWidth)) + kit.number("{part.label.gap}"))
  const shownValuesWidth =
    Math.max(
      ...rows.flatMap((values) => {
        const total = values.reduce<number>((sum, value) => sum + (value ?? 0), 0)
        if (stacked) return [labelWidth(totalText(total, values.includes(null)))]
        return values.map((value) => labelWidth(value === null ? "No data" : shown(value, digits, suffix)))
      }),
    ) + kit.number("{part.value-label.gap}")
  const firstNamesWidth = stacked
    ? 0
    : Math.max(
        0,
        ...rows[0]!.map((value, at) =>
          value === null || value <= 0 ? 0 : kit.directNameWidth(`${series[at]![0]}  ${shown(value, digits, suffix)}`),
        ),
      )
  const namesRoom = Math.max(0, firstNamesWidth - shownValuesWidth)
  return { namesWidth, valuesWidth: shownValuesWidth + namesRoom, namesRoom }
}

export const preferredPlotWidth = (
  { namesWidth, valuesWidth, namesRoom }: Widths,
  { width, minMarkWidth }: NonNullable<Input["preferredPlot"]>,
) => Math.max(width + namesRoom, namesWidth + valuesWidth + minMarkWidth)

export function seriesBars(
  { categories, series, suffix, orientation, mode, groupShare, gapShare, labelledShare = 0, preferredPlot }: Input,
  kit: Kit,
) {
  const vertical = orientation === "vertical"
  const stacked = mode !== "grouped"
  const normalised = mode === "100%"
  const maxNameWidth = vertical ? undefined : "{layout.region.barNames.w}"
  const comparison = vertical && series.length === 2
  if (series.some(([, values]) => values.length !== categories.length))
    throw new BlockPropertyError("series", "Give each series one value per category. Use null for a missing value.")
  if (stacked && series.some(([, values]) => values.some((value) => value !== null && value < 0)))
    throw new BlockPropertyError("series", "Use grouped bars for negative values.")
  if (categories.length < rules.fewest)
    advise(
      "categories",
      "block-count",
      "1 category leaves nothing to compare the series across. Add a category, or show one value per series with the single variant.",
    )
  if (categories.length > rules.most)
    advise(
      "categories",
      "block-count",
      `${String(categories.length)} categories are more than the ${String(rules.most)} that read well with several series. Keep the ones the title is about, or split the chart.`,
    )
  if (series.length < rules.leastSeries)
    advise(
      "series",
      "block-count",
      "1 series leaves nothing to compare within each category. Add a series, or give the values as rows in the single variant.",
    )
  const digits = digitsOf(series.flatMap(([, values]) => values))
  const rows = categories.map((name, at) => {
    const values = series.map(([, values]) => values[at] ?? null)
    const total = stacked ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0) : 0
    if (!Number.isFinite(total))
      throw new BlockPropertyError("series", "Use a larger unit to keep stack totals finite.")
    const incomplete = values.includes(null)
    const hasShares = total > 0 && !incomplete
    const onScale = (value: number) => (normalised ? value / total : value)
    let running = 0
    const segments = values.map((value) => {
      const from = stacked ? running : 0
      running = from + (value ?? 0)
      return normalised && !hasShares
        ? { value: null, from: 0, end: 0 }
        : { value, from: onScale(from), end: onScale(running) }
    })
    return { name, segments, total, incomplete, hasShares }
  })
  const scale = normalised
    ? valueScale([["Share", 1]]).scale
    : valueScale(
        rows.flatMap(({ name, segments, total }) =>
          stacked ? [[name, total] as const] : segments.map(({ value }) => [name, value] as const),
        ),
      ).scale
  const markText = (value: number, total: number) =>
    normalised ? shown((value / total) * fixedFacts.percentPerWhole, 0, "%") : shown(value, digits, suffix)
  const band = {
    kind: "band",
    count: categories.length,
    share: "{chart.barShare}",
  } as const
  const width = stacked ? groupShare : (groupShare - (series.length - 1) * gapShare) / series.length
  const groupKeys = keysOf(categories)
  const seriesKeys = keysOf(series.map(([name]) => name))
  const centreOf = (i: number, at: number) =>
    stacked ? i : i - groupShare * half + (width + gapShare) * at + width * half
  const bodyW = kit.number("{layout.region.body.w}")
  const bodyH = kit.number("{layout.region.body.h}")
  const named = (at: number, value: number, total: number) => `${series[at]![0]}  ${markText(value, total)}`
  const totalText = stackTotalText(mode, digits, suffix)
  const { namesWidth, valuesWidth, namesRoom } = seriesBarWidths(
    { categories, series, suffix, orientation, mode },
    kit,
    maxNameWidth === undefined ? 0 : kit.number(maxNameWidth),
  )
  const plotWidth =
    preferredPlot === undefined
      ? bodyW
      : Math.min(bodyW, preferredPlotWidth({ namesWidth, valuesWidth, namesRoom }, preferredPlot))
  const plotW = Math.max(0, plotWidth - namesWidth - valuesWidth)
  const unit = plotW / (scale.max - scale.min)
  const slot = plotLabelHeight(kit) / rows.length
  const seriesHeight = (slot * groupShare) / (stacked ? 1 : series.length)
  const segments = series.map(([words], at) => ({
    part: "segment" as const,
    words,
    props: {
      ramp: ramps[at]!,
      fill: comparison && at === 1 ? "outline" : "solid",
    },
  }))
  const inside = rows.map(({ segments, total }, i) =>
    segments.flatMap(({ value, from, end }, at): LegendAnchor[] => {
      if (value === null || (!vertical && value === 0)) return []
      const centre = centreOf(i, at)
      return [
        {
          place: {
            plot: vertical ? { x: centre, y: value } : { x: (from + end) * half, y: centre },
          },
          w: vertical ? (plotW * width) / rows.length : Math.abs(normalised ? end - from : value) * unit,
          h: vertical ? bodyH / rows.length : seriesHeight,
          ...(vertical || stacked ? { text: named(at, value, total) } : {}),
          side: vertical ? "above" : "inside",
          on: vertical || !isStrong(ramps[at]!) ? "page" : "accent",
        },
      ]
    }),
  )
  const besideEnds = rows.map(({ segments, total }, i) =>
    segments.flatMap(({ value }, at): LegendAnchor[] =>
      value === null || value === 0
        ? []
        : [
            {
              place: { plot: { x: value, y: centreOf(i, at) } },
              part: "value-label",
              text: named(at, value, total),
              w: value < 0 ? (value - scale.min) * unit : (scale.max - value) * unit + valuesWidth,
              h: (width + gapShare) * slot,
              side: value < 0 ? "left" : "right",
            },
          ],
    ),
  )
  const outsideStack = (i: number, side: "above" | "below") => {
    const spans = rows[i]!.segments.flatMap(({ value, from, end }) =>
      value === null || value === 0 ? [] : [{ from, to: end }],
    )
    if (spans.length !== series.length) return []
    const centres = spans.map(({ from, to }) => (from + to) * half)
    return centres.map((centre, at): LegendAnchor => {
      const before = at === 0 ? centre : (centre - centres[at - 1]!) * half
      const after =
        at === centres.length - 1 ? scale.max - centre + valuesWidth / unit : (centres[at + 1]! - centre) * half
      return {
        place: {
          plot: {
            x: centre,
            y: i + (side === "above" ? -groupShare : groupShare) * half,
          },
        },
        w: 2 * Math.min(before, after) * unit,
        h: (1 - groupShare) * slot,
        side,
      }
    })
  }
  const candidates = [
    ...inside.map((anchors, row) => ({
      row,
      merged: vertical || stacked,
      anchors,
    })),
    ...(vertical
      ? []
      : stacked
        ? [
            { row: 0, merged: false, anchors: outsideStack(0, "above") },
            {
              row: rows.length - 1,
              merged: false,
              anchors: outsideStack(rows.length - 1, "below"),
            },
          ]
        : besideEnds.map((anchors, row) => ({ row, merged: true, anchors }))),
  ]
  const { group, key, labels } = kit.legendNames(
    segments,
    candidates.map(({ anchors }) => anchors),
  )
  const namedRow = group === undefined || !candidates[group]!.merged ? undefined : candidates[group]!.row
  const children = rows.flatMap((row, i): readonly PartNode[] => {
    const { name, segments: marks, total, incomplete, hasShares } = row
    const key = groupKeys[i]!
    const groupSpan = [i - half, i + half] as const
    const placed = (along: number | readonly [number, number], value: number | readonly [number, number]) =>
      vertical ? { x: along, y: value } : { x: value, y: along }
    return [
      ...marks.flatMap(({ value, from, end }, at) => {
        const centre = centreOf(i, at)
        const categorySpan = [centre - width * half, centre + width * half] as const
        const ramp = ramps[at]!
        const mark = `${seriesKeys[at]!} in ${key}`
        const labelledInside =
          stacked && value !== null && value > 0 && (normalised ? end - from : value) >= scale.max * labelledShare
        const side = labelledInside ? "inside" : vertical ? (end < 0 ? "below" : "above") : end < 0 ? "left" : "right"
        return [
          ...(value === null || value === 0
            ? []
            : [
                kit.part(
                  "segment",
                  {
                    name: segments[at]!.props.fill === "outline" ? `Reference: ${mark}` : `Segment: ${mark}`,
                    ...segments[at]!.props,
                    orientation,
                    on: stacked && at > 0 ? "segment" : "zero",
                  },
                  { plot: placed(categorySpan, [from, end]) },
                ),
              ]),
          ...((labelledInside || !stacked) && namedRow !== i
            ? [
                kit.part(
                  "value-label",
                  {
                    name: `Value: ${mark}`,
                    text: value === null ? "No data" : markText(value, total),
                    side,
                    on: labelledInside && isStrong(ramp) ? "accent" : "page",
                    emphasis: value === null ? "muted" : "default",
                  },
                  {
                    plot: placed(centre, labelledInside ? (from + end) * half : end),
                  },
                ),
              ]
            : []),
        ]
      }),
      ...(stacked
        ? [
            kit.part(
              "value-label",
              {
                name: `Total: ${key}`,
                text: totalText(total, incomplete),
                side: "right",
              },
              { plot: { x: normalised ? Number(hasShares) : total, y: i } },
            ),
          ]
        : []),
      kit.part(
        "label",
        {
          name: `Name: ${key}`,
          text: name,
          size: "caption",
          side: vertical ? "below" : "left",
          emphasis: "muted",
        },
        vertical
          ? { plot: { x: groupSpan, y: "end" } }
          : {
              plot: { x: "start", y: i },
              sizing: {
                w: "hug",
                h: "hug",
                ...(maxNameWidth === undefined ? {} : { maxW: maxNameWidth }),
              },
            },
      ),
    ]
  })
  return {
    plot: plotFrame(
      "Plot",
      {
        sizing: {
          w: "fill",
          h: "fill",
          ...(preferredPlot === undefined ? {} : { maxW: plotWidth }),
        },
        x: vertical ? band : scale,
        y: vertical ? scale : band,
      },
      [...children, zeroAxis(kit, vertical ? "horizontal" : "vertical"), ...labels],
    ) satisfies LayoutFrame,
    key,
  }
}
