import { choice, emphasis, emphases, text } from "../block-props.js"
import { beside, sides } from "./beside.js"
import { definePart } from "./definition.js"
import { aligns, textBeside, textLayer } from "./text-layer.js"

export const label = definePart({
  name: "label",
  group: "text",
  tier: "simple",
  props: {
    name: text("Label"),
    text: text(""),
    emphasis,
    size: choice(["regular", "small", "caption"], "regular"),
    align: choice(aligns, "left"),
    side: choice(["none", ...sides], "none"),
  },
  variants: emphases,
  settings: { styles: { regular: "body", small: "label", caption: "caption" }, gap: "{part.label.gap}" },
  build: ({ size, side, ...words }, { styles, gap }) =>
    side === "none"
      ? textLayer(words, { style: styles[size] })
      : textBeside(words, { style: styles[size] }, { ...beside(side, gap), hug: false }),
})
