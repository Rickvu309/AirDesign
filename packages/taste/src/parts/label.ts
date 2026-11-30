import { choice, emphasis, emphases, level, text } from "../block-props.js"
import { beside, sides } from "./beside.js"
import { definePart } from "./define-part.js"
import { aligns, textBeside, textLayer } from "./text-layer.js"

export const label = definePart({
  name: "label",
  group: "text",
  tier: "simple",
  props: {
    name: text("Label"),
    text: text(""),
    emphasis,
    size: choice(["regular", "small", "caption", "minor"], "regular"),
    align: choice(aligns, "left"),
    side: choice(["none", ...sides], "none"),
    fit: choice(["wrap", "hug"], "wrap"),
    on: choice(["page", "accent"], "page"),
    lines: level(0, 16),
  },
  variants: emphases,
  settings: {
    looks: {
      regular: { style: "body" },
      small: { style: "label" },
      caption: { style: "caption" },
      minor: { style: "body2", size: "{part.label.minor}" },
    },
    gap: "{part.label.gap}",
    onAccent: { var: "background" },
  },
  build: ({ size, side, fit, on, lines, ...words }, { looks, gap, onAccent }) => {
    const look = on === "accent" ? { ...looks[size], color: onAccent } : looks[size]
    return side === "none"
      ? textLayer(words, { ...look, hug: fit === "hug", ...(lines === 0 ? {} : { lines }) })
      : textBeside(words, look, { ...beside(side, gap), hug: fit === "hug" })
  },
})
