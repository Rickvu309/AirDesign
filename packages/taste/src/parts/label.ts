import { choice, emphasis, emphases, text } from "../block-props.js"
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
  },
  build: ({ size, side, fit, ...words }, { looks, gap }) =>
    side === "none"
      ? textLayer(words, { ...looks[size], hug: fit === "hug" })
      : textBeside(words, looks[size], { ...beside(side, gap), hug: fit === "hug" }),
})
