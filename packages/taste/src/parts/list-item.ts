import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"
import { textLayer } from "./text-layer.js"

export const listItem = definePart({
  name: "list-item",
  group: "text",
  tier: "simple",
  props: {
    name: text("Points"),
    text: text(""),
    emphasis,
    size: choice(["regular", "small", "caption"], "regular"),
    marker: choice(["bullet", "number"], "bullet"),
  },
  variants: emphases,
  settings: {
    styles: { regular: "body", small: "body2", caption: "caption" },
    color: { var: "text2" },
    spaceAfter: "{part.list-item.spaceAfter}",
  },
  build: ({ size, marker, ...words }, { styles, color, spaceAfter }) =>
    textLayer(words, { style: styles[size], color, para: { list: marker, spaceAfter } }),
})
