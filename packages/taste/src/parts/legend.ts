import {
  BlockPropertyError,
  choice,
  counts,
  emphasis,
  emphases,
  list,
  keysOf,
  items,
  type Item,
  text,
  type Property,
  type Schema,
} from "../block-props.js"
import type { Child, LayoutFrame, PartNode, Place } from "../block-tree.js"
import { scaleKey, scaleKeyProps } from "./color-scale.js"
import { definePart, type Kit } from "./define-part.js"
import { aligns } from "./text-layer.js"

const samplePart = choice(
  [
    "area",
    "arrow",
    "bar",
    "bubble",
    "heat-cell",
    "line",
    "map-pin",
    "pictogram-unit",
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
  readonly sample?: string
  readonly labelEmphasis?: "muted"
  readonly diameter?: number
}
type Entry =
  | ({ readonly part: typeof samplePart.default; readonly words: string; readonly props?: SampleProps } & EntryNames)
  | { readonly part: "text"; readonly words: string; readonly key: string }

const words = text("")
const limits = counts({ row: 6, keys: 12 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function isValue(value: unknown): value is Schema[string]["default"] {
  if (value === null || typeof value === "boolean" || typeof value === "string") return true
  if (typeof value === "number") return Number.isFinite(value)
  if (Array.isArray(value)) return value.every(isValue)
  return isRecord(value) && Object.values(value).every(isValue)
}

const entry: Property<Entry> = {
  type: "a sample part, its label words and optional part props, or a text entry with a key and words",
  default: { part: "swatch", words: "Series" },
  accepts(value): value is Entry {
    if (!isRecord(value) || !words.accepts(value.words)) return false
    if (value.part === "text")
      return Object.keys(value).every((field) => ["part", "words", "key"].includes(field)) && words.accepts(value.key)
    return (
      samplePart.accepts(value.part) &&
      Object.keys(value).every((field) =>
        ["part", "words", "props", "key", "label", "sample", "labelEmphasis", "diameter"].includes(field),
      ) &&
      [value.key, value.label, value.sample].every((name) => name === undefined || words.accepts(name)) &&
      (value.labelEmphasis === undefined || value.labelEmphasis === "muted") &&
      (value.diameter === undefined ||
        (typeof value.diameter === "number" && Number.isFinite(value.diameter) && value.diameter > 0)) &&
      (value.props === undefined || (isRecord(value.props) && isValue(value.props)))
    )
  },
}

function sampleOf(entry: Exclude<Entry, { part: "text" }>, name: string, place: Place, kit: Kit, messages = false) {
  if (entry.part !== "arrow") return [kit.part(entry.part, { ...entry.props, name }, place)]
  return [
    kit.part("swatch", { name, mark: "anchor" }, place),
    kit.part("arrow", {
      route: "straight",
      ...entry.props,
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
    layout: { mode: "row", gap, padding: flat, align: "top-left" },
  } as const
  const purposePlace = {
    box: { ...origin, w: purpose },
    sizing: { w: "fixed", h: "hug" },
  } as const
  const figures = (amount: string, bold = false): LayoutFrame => ({
    type: "frame",
    name: "Amount column",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: 0, padding: flat, align: "top-right" },
    },
    children: [
      kit.part("label", {
        name: "Amount and share",
        text: bold ? `**${amount}**` : amount,
        align: "right",
        size: "caption",
        fit: "hug",
      }),
    ],
  })
  const keys = keysOf(rows.map(({ label }) => label))
  return {
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug", maxW: width },
      layout: { mode: "column", gap, padding: flat, align: "top-left" },
    },
    children: [
      ...rows.map(({ label, amount }, at): Child => ({
        type: "frame",
        name: `Use: ${keys[at]!}`,
        props: rowLayout,
        children: [
          ...(numbered ? [kit.part("marker-number", { name: "Marker", number: at + 1 })] : []),
          kit.part("list-item", { name: "Purpose", text: label, presentation: "plain", size: "caption" }, purposePlace),
          figures(amount),
        ],
      })),
      kit.part(
        "rule",
        { name: "Total rule" },
        {
          ...rowLayout,
          layout: { ...rowLayout.layout, padding: { ...flat, t: gap } },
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
    ],
  }
}

function siteKey(name: string, site: string, width: `{${string}}`, gap: `{${string}}`, kit: Kit): LayoutFrame {
  return {
    type: "frame",
    name,
    props: { sizing: hug, layout: { mode: "row", gap, padding: flat, align: "center-left" } },
    children: [
      {
        type: "frame",
        name: "Pin swatch",
        props: {
          box: { ...origin, w: width },
          sizing: { w: "fixed", h: "hug" },
          layout: { mode: "row", gap: 0, padding: flat, align: "center-center" },
        },
        children: [kit.part("map-pin", { name: "Key pin", label: "" })],
      },
      kit.part("label", { name: "Launch site name", text: `Launch site · ${site}`, size: "caption", fit: "hug" }),
    ],
  }
}

export const legend = definePart({
  name: "legend",
  group: "annotation",
  tier: "compound",
  props: {
    name: text("Key"),
    kind: choice(["categorical", "sequential"], "categorical"),
    prose: text(""),
    proseAlign: choice(aligns, "left"),
    entries: list(entry, [entry.default], limits.keys),
    flow: choice(["row", "column"], "row"),
    treatment: choice(["samples", "allocations", "map-site", "scale"], "samples"),
    ...scaleKeyProps,
    site: text(""),
    allocations: items<"label" | "amount">(["label", "amount"], [], { min: 0, max: limits.row }),
    marker: choice(["none", "numbered"], "none"),
    total: text(""),
    sampleSize: choice(["square", "diagram", "message", "cell", "native", "proportional"], "square"),
    heading: text(""),
    spacing: choice(["standard", "chart", "answer", "rating"], "standard"),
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
  ): LayoutFrame | PartNode => {
    if (prose !== "") return kit.part("label", { name, text: prose, size: "caption", align: proseAlign, emphasis })
    if (treatment === "allocations") return allocationKey(name, allocations, marker === "numbered", total, kit)
    if (treatment === "map-site") return siteKey(name, site, siteSample, rangeGap, kit)
    if (treatment === "scale")
      return scaleKey(
        { name, ...scale, keyed: true },
        { height: rangeSampleHeight, keyWidth: siteSample, near: rangeGap },
        kit,
      )
    if (flow === "row" && entries.length > limits.row)
      throw new BlockPropertyError("entries", `legend: use at most ${String(limits.row)} entries in a row.`)
    const messages = sampleSize === "message"
    const box = (w: number | `{${string}}`, h: number | `{${string}}`) =>
      ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false }) as const
    const fixed = { w: "fixed", h: "fixed" } as const
    const marksOf = (entry: Exclude<Entry, { part: "text" }>, name: string) => {
      const diagram = sampleSize === "diagram" || messages
      const place: Place = {
        box: box(messages ? message.width : diagram ? swatch : sample, diagram ? 0 : sample),
        sizing: { w: "fixed", h: diagram ? "fill" : "fixed" },
      }
      if (sampleSize === "native") return sampleOf(entry, name, {}, kit)
      if (sampleSize === "cell") return sampleOf(entry, name, { box: box(cell, cell), sizing: fixed }, kit)
      if (sampleSize === "proportional" && entry.diameter !== undefined) {
        return [
          {
            type: "frame" as const,
            name: `Sample: ${entry.words}`,
            props: {
              box: box(proportional.w, 0),
              sizing: { w: "fixed" as const, h: "fill" as const },
              layout: { mode: "row" as const, gap: 0, padding: flat, align: "center-center" as const },
            },
            children: sampleOf(entry, `Key: ${entry.words}`, { box: box(entry.diameter, entry.diameter) }, kit),
          },
        ]
      }
      return sampleOf(entry, name, place, kit, messages)
    }
    const compact = spacing === "rating" ? rating : spacing === "answer" ? answer : undefined
    return {
      type: "frame",
      name,
      props: {
        layout:
          flow === "row"
            ? compact === undefined
              ? {
                  mode: "row",
                  gap: messages ? message.gap : spacing === "chart" ? chartGap : gap,
                  padding: flat,
                  align: "center-left",
                  ...(messages ? {} : { wrap: true }),
                }
              : { mode: "row", gap: compact.gap, padding: { ...flat, b: compact.foot }, align: "center-left" }
            : { mode: "column", gap: columnGap, padding: flat, align: "top-left" },
      },
      children: [
        ...(heading === "" ? [] : [kit.part("header", { name: "Measure", text: heading, size: "smaller" })]),
        ...entries.map((entry, index) => {
          const { words: text } = entry
          if (entry.part === "text") return kit.part("label", { name: `${name}: ${entry.key}`, text, size: "caption" })
          const labelName =
            entry.label ?? (compact !== undefined ? "Words" : messages ? `Key label: ${text}` : `${name}: ${text}`)
          const diameter = sampleSize === "proportional" ? entry.diameter : undefined
          const sized = diameter !== undefined
          const label = kit.part("label", {
            name: labelName,
            text,
            size: "caption",
            fit: sized ? "wrap" : "hug",
            emphasis: entry.labelEmphasis ?? "default",
          })
          return {
            type: "frame",
            name:
              entry.key ??
              (sized
                ? `Size: ${text}`
                : messages
                  ? `Key: ${text}`
                  : spacing === "rating"
                    ? `${name} ${String(index + 1)}`
                    : spacing === "answer"
                      ? `${name}: ${text}`
                      : `${name}: ${text} entry`),
            props: {
              ...(sized
                ? {
                    box: box(0, Math.max(diameter + kit.number(proportionalPad), kit.number(proportional.row))),
                    sizing: { w: "fill", h: "fixed" },
                  }
                : { sizing: { w: "hug", h: "hug" } }),
              layout: {
                mode: "row",
                gap: sized ? proportionalGap : messages ? message.near : (compact?.near ?? near),
                padding: flat,
                align: "center-left",
              },
            },
            children: [
              ...marksOf(
                entry,
                entry.sample ??
                  (compact !== undefined ? "Mark" : messages ? `Swatch: ${text}` : `${name}: ${text} swatch`),
              ),
              label,
            ],
          } satisfies LayoutFrame
        }),
      ],
    }
  },
})
