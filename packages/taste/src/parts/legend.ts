import {
  BlockPropertyError,
  choice,
  counts,
  emphasis,
  emphases,
  list,
  text,
  type Property,
  type Schema,
} from "../block-props.js"
import { aligns } from "./text-layer.js"
import type { LayoutFrame, PartNode, Place } from "../block-tree.js"
import { definePart, type Kit } from "./define-part.js"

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
type EntryNames = { readonly key?: string; readonly label?: string; readonly sample?: string }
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
      Object.keys(value).every((field) => ["part", "words", "props", "key", "label", "sample"].includes(field)) &&
      [value.key, value.label, value.sample].every((name) => name === undefined || words.accepts(name)) &&
      (value.props === undefined || (isRecord(value.props) && isValue(value.props)))
    )
  },
}

function sampleOf(entry: Exclude<Entry, { part: "text" }>, name: string, place: Place, kit: Kit) {
  if (entry.part !== "arrow") return [kit.part(entry.part, { ...entry.props, name }, place)]
  return [
    kit.part("swatch", { name, mark: "anchor" }, place),
    kit.part("arrow", {
      route: "straight",
      ...entry.props,
      name: `${name} line`,
      from: name,
      to: name,
      direction: "left-right",
    }),
  ]
}

export const legend = definePart({
  name: "legend",
  group: "annotation",
  tier: "compound",
  props: {
    name: text("Key"),
    prose: text(""),
    proseAlign: choice(aligns, "left"),
    entries: list(entry, [entry.default], limits.keys),
    flow: choice(["row", "column"], "row"),
    sampleSize: choice(["square", "diagram"], "square"),
    spacing: choice(["standard", "chart"], "standard"),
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
  },
  build: (
    { name, prose, proseAlign, entries, flow, sampleSize, spacing, emphasis },
    { gap, columnGap, chartGap, near, swatch, sample },
    kit,
  ): LayoutFrame | PartNode => {
    if (prose !== "") return kit.part("label", { name, text: prose, size: "caption", align: proseAlign, emphasis })
    if (flow === "row" && entries.length > limits.row)
      throw new BlockPropertyError("entries", `legend: use at most ${String(limits.row)} entries in a row.`)
    const diagram = sampleSize === "diagram"
    const place: Place = {
      box: {
        x: 0,
        y: 0,
        w: diagram ? swatch : sample,
        h: diagram ? 0 : sample,
        rotation: 0,
        flipH: false,
        flipV: false,
      },
      sizing: { w: "fixed", h: diagram ? "fill" : "fixed" },
    }
    return {
      type: "frame",
      name,
      props: {
        layout:
          flow === "row"
            ? {
                mode: "row",
                gap: spacing === "chart" ? chartGap : gap,
                padding: flat,
                align: "center-left",
                wrap: true,
              }
            : {
                mode: "column",
                gap: columnGap,
                padding: flat,
                align: "top-left",
              },
      },
      children: entries.map((entry) => {
        const { words: text } = entry
        if (entry.part === "text")
          return kit.part("label", {
            name: `${name}: ${entry.key}`,
            text,
            size: "caption",
          })
        return {
          type: "frame",
          name: entry.key ?? `${name}: ${text} entry`,
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: { mode: "row", gap: near, padding: flat, align: "center-left" },
          },
          children: [
            ...sampleOf(entry, entry.sample ?? `${name}: ${text} swatch`, place, kit),
            kit.part("label", { name: entry.label ?? `${name}: ${text}`, text, size: "caption", fit: "hug" }),
          ],
        }
      }),
    }
  },
})
