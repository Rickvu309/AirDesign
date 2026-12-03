import { BlockPropertyError, keysOf, names, series, type Series } from "../block-props.js"
import type { LayoutFrame, PartNode } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import type { LegendAnchor } from "../parts/legend.js"
import { rampFill, rampSteps, isStrong } from "../ramps.js"
import { digitsOf, shown, plotLabelHeight, valueScale, zeroAxis } from "./chart.js"

export const seriesCategories = names(
  ["North", "Central", "South"],
  { min: 2, max: 8 },
  "category names in display order",
)
export const barSeries = series(
  [
    ["Actual", [28, 18, 14]],
    ["Plan", [21, 20, 13]],
  ],
  { min: 2, max: 4 },
  "2 to 4 [series name, [values]] pairs, one value per category, or null if unavailable",
)

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const half = 1 / 2
const [lightest, light, , dark, darkest] = rampSteps
const ramps = [darkest, light, dark, lightest].map((step) => rampFill("sequential", step))

type Input = {
  readonly categories: readonly string[]
  readonly series: readonly Series[]
  readonly suffix: string
  readonly orientation: "vertical" | "horizontal"
  readonly mode: "grouped" | "stacked"
  readonly groupShare: number
  readonly gapShare: number
  readonly labelledShare?: number
  readonly preferredPlot?: { readonly width: number; readonly minMarkWidth: number }
}

type Widths = { readonly namesWidth: number; readonly valuesWidth: number; readonly namesRoom: number }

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
  const stacked = mode === "stacked"
  if (vertical) return { namesWidth: 0, valuesWidth: 0, namesRoom: 0 }
  const digits = digitsOf(series.flatMap(([, values]) => values))
  const labelWidth = (text: string) => kit.labelSize(text).w
  const rows = categories.map((_, at) => series.map(([, values]) => values[at] ?? null))
  const namesWidth = Math.min(maxNameWidth, Math.max(...categories.map(labelWidth)) + kit.number("{part.label.gap}"))
  const shownValuesWidth =
    Math.max(
      ...rows.flatMap((values) => {
        const total = values.reduce<number>((sum, value) => sum + (value ?? 0), 0)
        if (stacked) return [labelWidth(values.includes(null) ? "Incomplete" : shown(total, digits, suffix))]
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
  const stacked = mode === "stacked"
  const maxNameWidth = vertical ? undefined : "{layout.region.barNames.w}"
  const comparison = vertical && series.length === 2
  if (series.some(([, values]) => values.length !== categories.length))
    throw new BlockPropertyError("series", "Give each series one value per category. Use null for a missing value.")
  if (stacked && series.some(([, values]) => values.some((value) => value !== null && value < 0)))
    throw new BlockPropertyError("series", "Use grouped bars for negative values.")
  const digits = digitsOf(series.flatMap(([, values]) => values))
  const rows = categories.map((name, at) => {
    const values = series.map(([, values]) => values[at] ?? null)
    const total = stacked ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0) : 0
    if (!Number.isFinite(total))
      throw new BlockPropertyError("series", "Use a larger unit to keep stack totals finite.")
    return { name, values, total }
  })
  const scale = valueScale(
    rows.flatMap(({ name, values, total }) =>
      stacked ? [[name, total] as const] : values.map((v) => [name, v] as const),
    ),
  )
  const band = { kind: "band", count: categories.length, share: "{chart.barShare}" } as const
  const width = stacked ? groupShare : (groupShare - (series.length - 1) * gapShare) / series.length
  const groupKeys = keysOf(categories)
  const seriesKeys = keysOf(series.map(([name]) => name))
  const centreOf = (i: number, at: number) =>
    stacked ? i : i - groupShare * half + (width + gapShare) * at + width * half
  const bodyW = kit.number("{layout.region.body.w}")
  const bodyH = kit.number("{layout.region.body.h}")
  const named = (at: number, value: number) => `${series[at]![0]}  ${shown(value, digits, suffix)}`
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
    props: { ramp: ramps[at]!, fill: comparison && at === 1 ? "outline" : "solid" },
  }))
  const inside = rows.map(({ values }, i) => {
    let start = 0
    return values.flatMap((value, at): LegendAnchor[] => {
      if (value === null || (!vertical && value === 0)) return []
      const from = stacked ? start : 0
      start = from + value
      const centre = centreOf(i, at)
      return [
        {
          place: { plot: vertical ? { x: centre, y: value } : { x: (from + start) * half, y: centre } },
          w: vertical ? (plotW * width) / rows.length : Math.abs(value) * unit,
          h: vertical ? bodyH / rows.length : seriesHeight,
          ...(vertical || stacked ? { text: named(at, value) } : {}),
          side: vertical ? "above" : "inside",
          on: vertical || !isStrong(ramps[at]!) ? "page" : "accent",
        },
      ]
    })
  })
  const besideEnds = rows.map(({ values }, i) =>
    values.flatMap((value, at): LegendAnchor[] =>
      value === null || value === 0
        ? []
        : [
            {
              place: { plot: { x: value, y: centreOf(i, at) } },
              part: "value-label",
              text: named(at, value),
              w: value < 0 ? (value - scale.min) * unit : (scale.max - value) * unit + valuesWidth,
              h: (width + gapShare) * slot,
              side: value < 0 ? "left" : "right",
            },
          ],
    ),
  )
  const outsideStack = (i: number, side: "above" | "below") => {
    const spans = rows[i]!.values.reduce<{ from: number; to: number }[]>((placed, value) => {
      const from = placed.at(-1)?.to ?? 0
      return value === null || value === 0 ? placed : [...placed, { from, to: from + value }]
    }, [])
    if (spans.length !== series.length) return []
    const centres = spans.map(({ from, to }) => (from + to) * half)
    return centres.map((centre, at): LegendAnchor => {
      const before = at === 0 ? centre : (centre - centres[at - 1]!) * half
      const after =
        at === centres.length - 1 ? scale.max - centre + valuesWidth / unit : (centres[at + 1]! - centre) * half
      return {
        place: { plot: { x: centre, y: i + (side === "above" ? -groupShare : groupShare) * half } },
        w: 2 * Math.min(before, after) * unit,
        h: (1 - groupShare) * slot,
        side,
      }
    })
  }
  const candidates = [
    ...inside.map((anchors, row) => ({ row, merged: vertical || stacked, anchors })),
    ...(vertical
      ? []
      : stacked
        ? [
            { row: 0, merged: false, anchors: outsideStack(0, "above") },
            { row: rows.length - 1, merged: false, anchors: outsideStack(rows.length - 1, "below") },
          ]
        : besideEnds.map((anchors, row) => ({ row, merged: true, anchors }))),
  ]
  const { group, key, labels } = kit.legendNames(
    segments,
    candidates.map(({ anchors }) => anchors),
  )
  const namedRow = group === undefined || !candidates[group]!.merged ? undefined : candidates[group]!.row
  const children = rows.flatMap(({ name, values, total }, i): readonly PartNode[] => {
    const key = groupKeys[i]!
    const groupSpan = [i - half, i + half] as const
    const placed = (along: number | readonly [number, number], value: number | readonly [number, number]) =>
      vertical ? { x: along, y: value } : { x: value, y: along }
    let start = 0
    return [
      ...values.flatMap((value, at) => {
        const from = stacked ? start : 0
        const end = from + (value ?? 0)
        start = end
        const centre = centreOf(i, at)
        const categorySpan = [centre - width * half, centre + width * half] as const
        const ramp = ramps[at]!
        const mark = `${seriesKeys[at]!} in ${key}`
        const labelledInside = stacked && value !== null && value > 0 && value >= scale.max * labelledShare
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
                    text: value === null ? "No data" : shown(value, digits, suffix),
                    side,
                    on: labelledInside && isStrong(ramp) ? "accent" : "page",
                    emphasis: value === null ? "muted" : "default",
                  },
                  { plot: placed(centre, labelledInside ? (from + end) * half : end) },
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
                text: values.includes(null) ? "Incomplete" : shown(total, digits, suffix),
                side: "right",
              },
              { plot: { x: total, y: i } },
            ),
          ]
        : []),
      kit.part(
        "label",
        { name: `Name: ${key}`, text: name, size: "caption", side: vertical ? "below" : "left", emphasis: "muted" },
        vertical
          ? { plot: { x: groupSpan, y: "end" } }
          : {
              plot: { x: "start", y: i },
              sizing: { w: "hug", h: "hug", ...(maxNameWidth === undefined ? {} : { maxW: maxNameWidth }) },
            },
      ),
    ]
  })
  return {
    plot: {
      type: "frame",
      name: "Plot",
      props: {
        sizing: { w: "fill", h: "fill", ...(preferredPlot === undefined ? {} : { maxW: plotWidth }) },
        layout: { mode: "plot", x: vertical ? band : scale, y: vertical ? scale : band, padding: flat },
      },
      children: [...children, zeroAxis(kit, vertical ? "horizontal" : "vertical"), ...labels],
    } satisfies LayoutFrame,
    key,
  }
}
