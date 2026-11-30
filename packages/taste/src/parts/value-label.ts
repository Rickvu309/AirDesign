import { choice, emphasis, emphases, text } from "../block-props.js"
import { beside, side } from "./beside.js"
import { definePart } from "./definition.js"
import { textBeside } from "./text-layer.js"

export const valueLabel = definePart({
  name: "value-label",
  group: "text",
  tier: "simple",
  props: {
    name: text("Value"),
    text: text(""),
    emphasis,
    side: side("right"),
    on: choice(["page", "accent"], "page"),
    size: choice(["regular", "large"], "regular"),
  },
  variants: emphases,
  settings: {
    styles: { regular: "caption", large: "body" },
    gap: "{part.value-label.gap}",
    onAccent: { var: "background" },
  },
  build: ({ name, text, emphasis, side, on, size }, { styles, gap, onAccent }) =>
    textBeside(
      { name, text, emphasis: emphasis === "muted" ? "muted" : "default" },
      { style: styles[size], bold: emphasis === "emphasised", ...(on === "accent" ? { color: onAccent } : {}) },
      { ...beside(side, gap), hug: true },
    ),
})
