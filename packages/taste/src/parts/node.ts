import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"
import { aligns, textLayer } from "./text-layer.js"

export const tones = ["quiet", "light"] as const
export const kinds = ["step", "decision", "start", "end"] as const

export const node = definePart({
  name: "node",
  group: "container",
  tier: "simple",
  props: {
    name: text("Node"),
    text: text(""),
    emphasis,
    tone: choice(tones, "quiet"),
    kind: choice(kinds, "step"),
    size: choice(["regular", "small", "detail"], "regular"),
    align: choice(aligns, "left"),
    type: text(""),
    technology: text(""),
    does: text(""),
  },
  variants: [...emphases, ...kinds],
  settings: {
    fills: { quiet: "background2", light: "accent1" },
    light: "{part.node.done}",
    outline: "accent1",
    weight: "{part.node.weight}",
    border: "text2",
    borders: {
      decision: "{part.node.border.decision}",
      start: "{part.node.border.start}",
      end: "{part.node.border.end}",
    },
    shapes: {
      decision: { kind: "preset", name: "flowChartDecision" },
      start: { kind: "ellipse" },
      end: { kind: "ellipse" },
    },
    insets: { regular: "{part.node.inset}", small: "{part.node.inset}", detail: "{part.node.inset.detail}" },
    styles: { regular: "body", small: "body2", detail: "caption" },
  },
  build: (
    { size, tone, kind, emphasis, type, technology, does, ...words },
    { fills, light, outline, weight, border, borders, shapes, insets, styles },
  ) => {
    const kindOf = [type, technology].filter((each) => each !== "").join(": ")
    const detail = [kindOf === "" ? "" : `[${kindOf}]`, does].filter((each) => each !== "")
    const said = detail.length === 0 ? words : { ...words, text: [`**${words.text}**`, ...detail].join("\n") }
    const step = kind === "step"
    const layer = textLayer(
      { ...said, emphasis: emphasis === "muted" ? "muted" : "default" },
      { style: styles[size], bold: detail.length === 0, alignV: "center", ...(step ? { inset: insets[size] } : {}) },
    )
    const ringed =
      emphasis === "emphasised"
        ? { color: outline, weight }
        : step
          ? undefined
          : { color: border, weight: borders[kind] }
    return {
      ...layer,
      props: {
        ...layer.props,
        ...(step ? {} : { geometry: shapes[kind] }),
        fills: [{ kind: "solid", color: { var: fills[tone] }, ...(tone === "light" ? { opacity: light } : {}) }],
        strokes: ringed === undefined ? [] : [{ kind: "solid", color: { var: ringed.color } }],
        stroke: { weight: ringed?.weight ?? weight, align: "inside", dash: "solid" },
      },
    }
  },
})
