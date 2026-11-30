import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"
import { textLayer } from "./text-layer.js"

export const listItem = definePart({
  name: "list-item",
  group: "text",
  tier: "simple",
  props: { name: text("Points"), text: text(""), emphasis, size: choice(["regular", "small"], "regular") },
  variants: emphases,
  settings: {
    styles: { regular: "body", small: "body2" },
    color: { var: "text2" },
    para: { list: "bullet", spaceAfter: "{part.list-item.spaceAfter}" },
  },
  build: ({ size, ...words }, { styles, color, para }) => textLayer(words, { style: styles[size], color, para }),
})
