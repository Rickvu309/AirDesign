import { choice, emphasis, emphases, text } from "../block-props.js"
import { beside, sides } from "./beside.js"
import { definePart } from "./define-part.js"
import { textBeside, textLayer } from "./text-layer.js"

export const valueLabel = definePart({
  name: "value-label",
  group: "text",
  tier: "simple",
  props: {
    name: text("Value"),
    text: text(""),
    emphasis,
    side: choice(["none", ...sides], "right"),
    on: choice(["page", "accent"], "page"),
    size: choice(["regular", "large"], "regular"),
    ink: choice(["text", "accent"], "text"),
    fit: choice(["hug", "wrap"], "hug"),
    from: choice(["edge", "centre", "bubble", "series"], "edge"),
  },
  variants: emphases,
  settings: {
    styles: { regular: "caption", large: "body" },
    gaps: {
      edge: "{part.value-label.gap}",
      series: "{part.value-label.gap.series}",
      centre: "{part.value-label.gap.centre}",
      bubble: "{part.value-label.gap.bubble}",
    },
    onAccent: { var: "background" },
  },
  build: ({ name, text, emphasis, side, on, size, from, ink, fit }, { styles, gaps, onAccent }) => {
    const words = {
      name,
      text,
      emphasis: ink === "accent" && emphasis === "emphasised" ? emphasis : emphasis === "muted" ? "muted" : "default",
    } as const
    const look = {
      style: styles[size],
      bold: emphasis === "emphasised",
      ...(on === "accent" ? { color: onAccent } : {}),
    }
    return side === "none"
      ? textLayer(words, look)
      : textBeside(words, look, { ...beside(side, gaps[from]), hug: fit === "hug" })
  },
})
