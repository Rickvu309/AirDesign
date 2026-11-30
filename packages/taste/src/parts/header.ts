import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"
import { textLayer } from "./text-layer.js"

export const header = definePart({
  name: "header",
  group: "text",
  tier: "simple",
  props: {
    name: text("Header"),
    text: text(""),
    emphasis,
    size: choice(["smaller", "small", "regular", "large"], "regular"),
  },
  variants: emphases,
  settings: {
    sizes: {
      smaller: { style: "body2", bold: true },
      small: { style: "body", bold: true },
      regular: { style: "heading" },
      large: { style: "display" },
    },
  },
  build: ({ size, ...words }, { sizes }) => textLayer(words, sizes[size]),
})
