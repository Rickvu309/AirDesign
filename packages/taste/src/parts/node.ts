import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"
import { aligns, textLayer } from "./text-layer.js"

export const tones = ["quiet", "light"] as const

export const node = definePart({
  name: "node",
  group: "container",
  tier: "simple",
  props: {
    name: text("Node"),
    text: text(""),
    emphasis,
    tone: choice(tones, "quiet"),
    size: choice(["regular", "small"], "regular"),
    align: choice(aligns, "left"),
  },
  variants: emphases,
  settings: {
    fills: { quiet: "background2", light: "accent1" },
    light: "{part.node.done}",
    outline: "accent1",
    weight: "{part.node.weight}",
    inset: "{part.node.inset}",
    styles: { regular: "body", small: "body2" },
  },
  build: ({ size, tone, emphasis, ...words }, { fills, light, outline, weight, inset, styles }) => {
    const layer = textLayer(
      { ...words, emphasis: emphasis === "muted" ? "muted" : "default" },
      { style: styles[size], bold: true, alignV: "center", inset },
    )
    return {
      ...layer,
      props: {
        ...layer.props,
        fills: [{ kind: "solid", color: { var: fills[tone] }, ...(tone === "light" ? { opacity: light } : {}) }],
        strokes: emphasis === "emphasised" ? [{ kind: "solid", color: { var: outline } }] : [],
        stroke: { weight, align: "inside", dash: "solid" },
      },
    }
  },
})
