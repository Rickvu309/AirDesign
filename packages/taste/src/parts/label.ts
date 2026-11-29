import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"
import { aligns, textLayer } from "./text-layer.js"

export const label = definePart({
  name: "label",
  group: "text",
  tier: "simple",
  props: {
    name: text("Label"),
    text: text(""),
    emphasis,
    size: choice(["regular", "small"], "regular"),
    align: choice(aligns, "left"),
  },
  variants: emphases,
  settings: { styles: { regular: "body", small: "label" } },
  build: ({ size, ...words }, { styles }) => textLayer(words, { style: styles[size] }),
})
