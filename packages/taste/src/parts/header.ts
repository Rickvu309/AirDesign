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
    size: choice(["minor", "smaller", "small", "regular", "large"], "regular"),
    lastWords: choice(["apart", "together"], "apart"),
  },
  variants: emphases,
  settings: {
    sizes: {
      minor: { style: "body2", bold: true, size: "{part.header.minor}" },
      smaller: { style: "body2", bold: true },
      small: { style: "body", bold: true },
      regular: { style: "heading" },
      large: { style: "display" },
    },
  },
  build: ({ size, lastWords, ...words }, { sizes }) =>
    textLayer(words, { ...sizes[size], lastWordsTogether: lastWords === "together" }),
})
