import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { aligns, textLayer } from "./text-layer.js"

export const caption = definePart({
  name: "caption",
  group: "text",
  tier: "simple",
  props: {
    name: text("Caption"),
    text: text(""),
    emphasis,
    align: choice(aligns, "left"),
    size: choice(["regular", "compact"], "regular"),
  },
  variants: emphases,
  settings: { styles: { regular: "body2", compact: "caption" }, color: { var: "text2" } },
  build: ({ size, ...words }, { styles, color }) => textLayer(words, { style: styles[size], color }),
})
