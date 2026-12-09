import {
  BlockPropertyError,
  choice,
  counts,
  emphasis,
  emphases,
  keysOf,
  list,
  items,
  type Item,
  text,
  type Property,
  type Schema,
} from "../../tree/index.js"
import {
  type Child,
  type LayoutFrame,
  type PartNode,
  type Place,
  columnFrame,
  noPadding,
  rowFrame,
} from "../../tree/index.js"
import type { Side } from "../beside.js"
import { scaleKey, scaleKeyProps } from "../scale-key.js"
import { definePart, type Kit } from "../define-part.js"
import { aligns } from "../text-layer.js"

const samplePart = choice(
  [
    "area",
    "arrow",
    "bar",
    "bubble",
    "heat-cell",
    "line",
    "map-pin",
    "point",
    "rating",
    "segment",
    "status-mark",
    "step-line",
    "swatch",
    "target-mark",
  ],
  "swatch",
)
type SampleProps = Readonly<Record<string, Schema[string]["default"]>>
type EntryNames = {
  readonly key?: string
  readonly label?: string
  readonly labelKey?: string
  readonly sample?: string
  readonly labelEmphasis?: "muted"
  readonly diameter?: number
}
export type LegendEntry =
  | ({ readonly part: typeof samplePart.default; readonly words: string; readonly props?: SampleProps } & EntryNames)
  | { readonly part: "text"; readonly words: string; readonly key: string; readonly muted?: boolean }

const words = text("")
const limits = counts({ row: 6, keys: 12 })
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function isValue(value: unknown): value is Schema[string]["default"] {
  if (value === null || typeof value === "boolean" || typeof value === "string") return true
  if (typeof value === "number") return Number.isFinite(value)
  if (Array.isArray(value)) return value.every(isValue)
  return isRecord(value) && Object.values(value).every(isValue)
}

const entry: Property<LegendEntry> = {
  type: "a sample part, its label words and optional part props, or a text entry with a key and words",
  default: { part: "swatch", words: "Series" },
  accepts(value): value is LegendEntry {
    if (!isRecord(value) || !words.accepts(value.words)) return false
    if (value.part === "text")
      return (
        Object.keys(value).every((field) => ["part", "words", "key", "muted"].includes(field)) &&
        words.accepts(value.key) &&
        (value.muted === undefined || typeof value.muted === "boolean")
      )
    return (
      samplePart.accepts(value.part) &&
      Object.keys(value).every((field) =>
        ["part", "words", "props", "key", "label", "labelKey", "sample", "labelEmphasis", "diameter"].includes(field),
      ) &&
      [value.key, value.label, value.labelKey, value.sample].every(
        (name) => name === undefined || words.accepts(name),
      ) &&
      (value.labelEmphasis === undefined || value.labelEmphasis === "muted") &&
      (value.diameter === undefined ||
        (typeof value.diameter === "number" && Number.isFinite(value.diameter) && value.diameter > 0)) &&
      (value.props === undefined || (isRecord(value.props) && isValue(value.props)))
    )
  },
}

function sampleOf(
  entry: Exclude<LegendEntry, { part: "text" }>,
  name: string,
  place: Place,
  kit: Kit,
  messages = false,
  legendEmphasis: "default" | "emphasised" | "muted" = "default",
) {
  const quiet = legendEmphasis === "muted" && entry.props?.emphasis === undefined ? { emphasis: "muted" as const } : {}
  if (entry.part !== "arrow") return [kit.part(entry.part, { ...entry.props, ...quiet, name }, place)]
  return [
    kit.part("swatch", { name, mark: "anchor" }, place),
    kit.part("arrow", {
      route: "straight",
      ...entry.props,
      ...quiet,
      name: `${name} ${messages ? "arrow" : "line"}`,
      from: name,
      to: name,
      direction: messages ? "left" : "left-right",
    }),
  ]
}

type Allocation = Item<"label" | "amount">
const allocationSettings = {
  purpose: "{part.legend.allocationPurpose}",
  width: "{part.legend.allocationWidth}",
  gap: "{part.legend.allocationGap}",
  markerWidth: "{part.legend.allocationMarkerWidth}",
} as const
const origin = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const
const hug = { w: "hug", h: "hug" } as const

function allocationKey(
  name: string,
  rows: readonly Allocation[],
  numbered: boolean,
  total: string,
  kit: Kit,
): LayoutFrame {
  const { purpose, width, gap, markerWidth } = allocationSettings
  const rowLayout = {
    sizing: { w: "fill", h: "hug" },
    layout: { mode: "row", gap, padding: noPadding, align: "top-left" },
  } as const
  const purposePlace = {
    box: { ...origin, w: purpose },
    sizing: { w: "fixed", h: "hug" },
  } as const
  const figures = (amount: string, bold = false): LayoutFrame =>
    rowFrame("Amount column", { sizing: { w: "fill", h: "hug" }, align: "top-right" }, [
      kit.part("label", {
        name: "Amount and share",
        text: bold ? `**${amount}**` : amount,
        align: "right",
        size: "caption",
        fit: "hug",
      }),
    ])
  const keys = keysOf(rows.map(({ label }) => label))
  return columnFrame(name, { sizing: { w: "fill", h: "hug", maxW: width }, gap }, [
    ...rows.map(({ label, amount }, at): Child => ({
      type: "frame",
      name: `Use: ${keys[at]!}`,
      props: rowLayout,
      children: [
        ...(numbered ? [kit.part("marker-number", { name: "Marker", number: at + 1 })] : []),
        numbered
          ? kit.part(
              "list-item",
              { name: "Purpose", text: label, presentation: "plain", size: "caption" },
              purposePlace,
            )
          : kit.part("label", { name: "Purpose", text: label, size: "caption" }, purposePlace),
        figures(amount),
      ],
    })),
    kit.part(
      "rule",
      { name: "Total rule" },
      {
        ...rowLayout,
        layout: { ...rowLayout.layout, padding: { ...noPadding, t: gap } },
        children: [
          ...(numbered
            ? [
                {
                  type: "frame" as const,
                  name: "Marker space",
                  props: { box: { ...origin, w: markerWidth }, sizing: { w: "fixed" as const, h: "fixed" as const } },
                  children: [],
                },
              ]
            : []),
          kit.part("label", { name: "Total", text: "**Total**", size: "caption" }, purposePlace),
          figures(total, true),
        ],
      },
    ),
  ])
}

function siteKey(name: string, site: string, width: `{${string}}`, gap: `{${string}}`, kit: Kit): LayoutFrame {
  return rowFrame(name, { sizing: hug, gap, align: "center-left" }, [
    rowFrame("Pin swatch", { box: { ...origin, w: width }, sizing: { w: "fixed", h: "hug" }, align: "center-center" }, [
      kit.part("map-pin", { name: "Key pin", label: "" }),
    ]),
    kit.part("label", { name: "Launch site name", text: `Launch site: ${site}`, size: "caption", fit: "hug" }),
  ])
}

export const legend = definePart({
  name: "legend",
  group: "annotation",
  tier: "compound",
  holds: true,
  props: {
    name: text("Key"),
    kind: choice(["categorical", "sequential"], "categorical"),
    prose: text(""),
    proseAlign: choice(aligns, "left"),
    entries: list(entry, [entry.default], limits.keys),
    flow: choice(["row", "column"], "row"),
    treatment: choice(["samples", "allocations", "map-site", "scale", "phase-scale"], "samples"),
    ...scaleKeyProps,
    site: text(""),
    allocations: items<"label" | "amount">(["label", "amount"], [], { min: 0, max: limits.row }),
    marker: choice(["none", "numbered"], "none"),
    total: text(""),
    sampleSize: choice(["square", "diagram", "message", "cell", "native", "proportional"], "square"),
    heading: text(""),
    spacing: choice(["standard", "chart", "series", "pictogram", "answer", "rating"], "standard"),
    emphasis,
  },
  variants: emphases,
  settings: {
    swatch: "{part.legend.swatch}",
    sample: "{part.legend.sample}",
    chartGap: "{part.legend.chartGap}",
    gap: "{part.legend.gap}",
    columnGap: "{part.legend.columnGap}",
    near: "{part.legend.near}",
    message: {
      width: "{part.legend.message.width}",
      gap: "{part.legend.message.gap}",
      near: "{part.legend.message.near}",
    },
    siteSample: "{part.legend.siteSample}",
    rangeSampleHeight: "{part.legend.rangeSampleHeight}",
    rangeGap: "{part.legend.rangeGap}",
    proportional: { w: "{part.legend.proportional.w}", row: "{part.legend.proportional.row}" },
    cell: "{part.legend.cell}",
    proportionalGap: "{part.legend.proportionalGap}",
    proportionalPad: "{part.legend.proportionalPad}",
    answer: { gap: "{part.legend.answer.gap}", near: "{part.legend.near}", foot: "{part.legend.key.foot}" },
    rating: { gap: "{part.legend.rating.gap}", near: "{part.legend.rating.near}", foot: "{part.legend.key.foot}" },
  },
  build: (
    {
      name,
      prose,
      proseAlign,
      entries,
      flow,
      sampleSize,
      heading,
      spacing,
      emphasis,
      treatment,
      site,
      allocations,
      marker,
      total,
      ...scale
    },
    {
      gap,
      columnGap,
      chartGap,
      near,
      swatch,
      sample,
      message,
      siteSample,
      rangeSampleHeight,
      rangeGap,
      cell,
      proportional,
      proportionalGap,
      proportionalPad,
      answer,
      rating,
    },
    kit,
    samples,
  ): LayoutFrame | PartNode => {
    if (prose !== "") return kit.part("label", { name, text: prose, size: "caption", align: proseAlign, emphasis })
    if (treatment === "allocations") return allocationKey(name, allocations, marker === "numbered", total, kit)
    if (treatment === "map-site") return siteKey(name, site, siteSample, rangeGap, kit)
    if (treatment === "scale" || treatment === "phase-scale")
      return scaleKey(
        { name, ...scale, keyed: true, edge: treatment === "phase-scale" ? "phase-map" : "map" },
        { height: rangeSampleHeight, keyWidth: siteSample, near: rangeGap },
        kit,
      )
    if (flow === "row" && entries.length > limits.row)
      throw new BlockPropertyError("entries", `legend: use at most ${String(limits.row)} entries in a row.`)
    const messages = sampleSize === "message"
    const box = (w: number | `{${string}}`, h: number | `{${string}}`) =>
      ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false }) as const
    const fixed = { w: "fixed", h: "fixed" } as const
    const marksOf = (entry: Exclude<LegendEntry, { part: "text" }>, name: string) => {
      const diagram = sampleSize === "diagram" || messages
      const place: Place = {
        box: box(messages ? message.width : diagram ? swatch : sample, diagram ? 0 : sample),
        sizing: { w: "fixed", h: diagram ? "fill" : "fixed" },
      }
      if (sampleSize === "proportional" && entry.part === "swatch")
        return sampleOf(entry, name, { box: box(sample, sample), sizing: fixed }, kit, messages, emphasis)
      if (sampleSize === "native") return sampleOf(entry, name, {}, kit, false, emphasis)
      if (sampleSize === "cell")
        return sampleOf(entry, name, { box: box(cell, cell), sizing: fixed }, kit, false, emphasis)
      if (sampleSize === "proportional" && entry.diameter !== undefined) {
        return [
          {
            type: "frame" as const,
            name: `Sample: ${entry.words}`,
            props: {
              box: box(proportional.w, 0),
              sizing: { w: "fixed" as const, h: "fill" as const },
              layout: { mode: "row" as const, gap: 0, padding: noPadding, align: "center-center" as const },
            },
            children: sampleOf(
              entry,
              `Key: ${entry.words}`,
              { box: box(entry.diameter, entry.diameter) },
              kit,
              false,
              emphasis,
            ),
          },
        ]
      }
      return sampleOf(entry, name, place, kit, messages, emphasis)
    }
    const pictogram = spacing === "pictogram"
    const series = spacing === "series"
    const keys = keysOf(entries.map((entry) => entry.key ?? entry.words))
    const compact = spacing === "rating" ? rating : spacing === "answer" ? answer : undefined
    return {
      type: "frame",
      name,
      props: {
        ...(pictogram ? { sizing: { w: "fill", h: "hug" } } : {}),
        layout:
          flow === "row"
            ? compact === undefined
              ? {
                  mode: "row",
                  gap: messages ? message.gap : spacing === "chart" || series || pictogram ? chartGap : gap,
                  padding: noPadding,
                  align: "center-left",
                  ...(messages ? {} : { wrap: true }),
                }
              : { mode: "row", gap: compact.gap, padding: { ...noPadding, b: compact.foot }, align: "center-left" }
            : { mode: "column", gap: columnGap, padding: noPadding, align: "top-left" },
      },
      children: [
        ...(heading === "" ? [] : [kit.part("header", { name: "Measure", text: heading, size: "smaller" })]),
        ...entries.map((entry, index) => {
          const { words: text } = entry
          if (entry.part === "text")
            return kit.part("label", {
              name: pictogram ? entry.key : `${name}: ${entry.key}`,
              text,
              size: "caption",
              ...(entry.muted ? { emphasis: "muted", fit: "hug" } : {}),
            })
          const key = keys[index]!
          const entryName = `${pictogram ? "Key" : name}: ${key}`
          const labelName =
            entry.label ??
            (compact !== undefined
              ? "Words"
              : messages
                ? `Key label: ${text}`
                : series || pictogram
                  ? entryName
                  : `${name}: ${text}`)
          const proportionalSwatch = sampleSize === "proportional" && entry.part === "swatch"
          const diameter = sampleSize === "proportional" && !proportionalSwatch ? entry.diameter : undefined
          const sized = diameter !== undefined
          const words = { name: labelName, text, emphasis: entry.labelEmphasis ?? "default" }
          const label =
            entry.part === "target-mark" && !sized
              ? kit.part("threshold-label", { ...words, treatment: "key" })
              : kit.part("label", { ...words, size: "caption", fit: sized || proportionalSwatch ? "wrap" : "hug" })
          return {
            type: "frame",
            name:
              series || pictogram
                ? entry.key?.startsWith(`${name}: `)
                  ? entry.key
                  : entryName
                : (entry.key ??
                  (sized
                    ? `Size: ${text}`
                    : messages
                      ? `Key: ${text}`
                      : spacing === "rating"
                        ? `${name} ${String(index + 1)}`
                        : spacing === "answer"
                          ? `${name}: ${text}`
                          : `${name}: ${text} entry`)),
            props: {
              ...(sized
                ? {
                    box: box(0, Math.max(diameter + kit.number(proportionalPad), kit.number(proportional.row))),
                    sizing: { w: "fill", h: "fixed" },
                  }
                : { sizing: { w: proportionalSwatch ? "fill" : "hug", h: "hug" } }),
              layout: {
                mode: "row",
                gap: sized ? proportionalGap : messages || pictogram ? message.near : (compact?.near ?? near),
                padding: noPadding,
                align: proportionalSwatch ? "top-left" : "center-left",
              },
            },
            children: [
              ...(samples[index] === undefined
                ? marksOf(
                    entry,
                    entry.sample ??
                      (compact !== undefined
                        ? "Mark"
                        : messages
                          ? `Swatch: ${text}`
                          : series
                            ? `Swatch: ${key}`
                            : pictogram
                              ? `${entryName} swatch`
                              : `${name}: ${text} swatch`),
                  )
                : [samples[index]]),
              entry.labelKey === undefined ? label : { ...label, key: entry.labelKey },
            ],
          } satisfies LayoutFrame
        }),
      ],
    }
  },
})

export type LegendAnchor = {
  readonly place: Place
  readonly w: number
  readonly h: number
  readonly text?: string
  readonly part?: "label" | "value-label"
  readonly on?: "page" | "accent"
  readonly backdrop?: "page"
  readonly emphasis?: "emphasised"
  readonly side?: "none" | Side
  readonly from?: "centre"
}

export type LegendGroups = readonly (readonly LegendAnchor[])[] | "named"
export type LegendPlacement = {
  readonly labels: readonly PartNode[]
  readonly key?: PartNode | LayoutFrame
  readonly group?: number
}

export type LegendSampleSize = typeof legend.props.sampleSize.default

export const directNameWidth = (kit: Kit, text: string) => kit.labelSize(text).w + 2 * kit.number("{part.legend.near}")

export const seriesKeyEntryWidth = (kit: Kit, text: string) =>
  kit.labelSize(text).w + kit.number(legend.settings.sample) + kit.number(legend.settings.near)

export function legendNames(
  kit: Kit,
  entries: readonly LegendEntry[],
  groups: LegendGroups,
  sampleSize: LegendSampleSize = "square",
  fallback?: () => PartNode | LayoutFrame,
): LegendPlacement {
  if (groups === "named" || entries.length === 0) return { labels: [] }
  const keys = keysOf(entries.map((entry) => entry.key ?? entry.words))
  const labelKey = (at: number) => `Series label: ${keys[at]!}`
  const keyed = () =>
    kit.part(
      "legend",
      {
        entries: entries.map((entry, at) => (entry.part === "text" ? entry : { ...entry, labelKey: labelKey(at) })),
        spacing: "series",
        sampleSize,
      },
      { sizing: { w: "fill", h: "hug" } },
    )
  const clearance = kit.number("{part.legend.near}")
  const group = groups.findIndex(
    (anchors) =>
      anchors.length === entries.length &&
      anchors.every(({ text, w, h }, i) => {
        const words = text ?? entries[i]!.words
        return kit.directNameWidth(words) <= w && kit.labelSize(words).h + clearance <= h
      }),
  )
  if (group < 0) return { labels: [], key: (fallback ?? keyed)() }
  return {
    group,
    labels: groups[group]!.map(({ place, text, part, on, backdrop, side, from, emphasis }, i) => {
      const entry = entries[i]!
      const words = {
        name: ("label" in entry ? entry.label : undefined) ?? `Series: ${keys[i]!}`,
        text: text ?? entry.words,
        ...(emphasis === undefined ? {} : { emphasis }),
      }
      const label =
        part === undefined && entry.part === "target-mark"
          ? kit.part("threshold-label", { ...words, treatment: "direct", side: side ?? "none" }, place)
          : kit.part(
              part ?? "label",
              {
                ...words,
                ...(part === "value-label" ? { side: "none" } : { size: "caption", fit: "hug" }),
                ...(part !== "value-label" && backdrop !== undefined ? { backdrop } : {}),
                ...(side === undefined ? {} : { side }),
                ...(on === undefined ? {} : { on }),
                ...(from === undefined ? {} : { from }),
              },
              place,
            )
      return entry.part !== "text" && (text === undefined || text === entry.words)
        ? { ...label, key: labelKey(i) }
        : label
    }),
  }
}
