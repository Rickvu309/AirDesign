import type { Case, PartSample, SampleNode } from "./sample.js"

const cases: readonly (Case & { readonly text: string })[] = [
  ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text: "Segment" })),
  { hard: "Long text", text: "Delivery exceptions\nthis quarter" },
  { hard: "Empty text", text: "" },
  { hard: "Number text", text: "1,248.75" },
]

const sizes = ["{size.20}", "{size.28}", "{size.40}"]

const ruleColor: Readonly<Record<string, string>> = { default: "text", emphasised: "accent1", muted: "text2" }
const labelColor: Readonly<Record<string, string>> = { default: "text2", emphasised: "accent1", muted: "text2" }

const label = (name: string, chars: string, align: string, emphasis: string, size: string) => ({
  type: "shape",
  name,
  props: {
    geometry: { kind: "rect" },
    sizing: { w: "fill", h: "fill" },
    text: {
      chars,
      spans: chars === "" ? [] : [{ end: chars.length, size, color: { var: labelColor[emphasis] } }],
      paras: chars.split("\n").map(() => ({ align: align === "end" ? "right" : "left", wrap: "pretty" })),
      style: "label",
      resize: "height",
      alignV: "bottom",
    },
  },
})

const row = (emphasis: string, children: readonly SampleNode[]) => {
  const weight = emphasis === "emphasised" ? "{part.header-row.emphasisWeight}" : "{part.header-row.weight}"
  return {
    type: "frame",
    name: "Header",
    props: {
      sizing: { w: "fill", h: "hug" },
      strokes: [{ kind: "solid", color: { var: ruleColor[emphasis] } }],
      stroke: { weight, align: "inside", dash: "solid", sides: { b: weight } },
      layout: {
        mode: "grid",
        columns: [{ fr: 1 }, "hug"],
        rows: ["hug"],
        gap: "{space.300}",
        padding: { t: "{space.100}", r: 0, b: "{space.150}", l: 0 },
      },
    },
    children,
  }
}

export function headerRowSpecimens(): readonly PartSample[] {
  return cases.flatMap(({ hard, text, emphasis = "default" }) =>
    sizes.map((size, column) => {
      const numeric = hard === "Number text"
      const props = { emphasis, text }
      const node = row(emphasis, [
        label("Entry", numeric ? "Revenue" : text, "start", emphasis, size),
        label("Second entry", numeric ? text : "Region", "end", emphasis, size),
      ])
      return { hard, props, node, column, empty: hard === "Empty text" }
    }),
  )
}
