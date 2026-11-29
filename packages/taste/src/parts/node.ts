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
    size: choice(["regular", "small", "detail"], "regular"),
    align: choice(aligns, "left"),
    type: text(""),
    technology: text(""),
    does: text(""),
  },
  variants: emphases,
  settings: {
    fills: { quiet: "background2", light: "accent1" },
    light: "{part.node.done}",
    outline: "accent1",
    weight: "{part.node.weight}",
    insets: { regular: "{part.node.inset}", small: "{part.node.inset}", detail: "{part.node.inset.detail}" },
    styles: { regular: "body", small: "body2", detail: "caption" },
  },
  build: (
    { size, tone, emphasis, type, technology, does, ...words },
    { fills, light, outline, weight, insets, styles },
  ) => {
    const kind = [type, technology].filter((each) => each !== "").join(": ")
    const detail = [kind === "" ? "" : `[${kind}]`, does].filter((each) => each !== "")
    const said = detail.length === 0 ? words : { ...words, text: [`**${words.text}**`, ...detail].join("\n") }
    const layer = textLayer(
      { ...said, emphasis: emphasis === "muted" ? "muted" : "default" },
      { style: styles[size], bold: detail.length === 0, alignV: "center", inset: insets[size] },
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
