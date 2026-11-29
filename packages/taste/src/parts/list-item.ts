import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"
import { textLayer } from "./text-layer.js"

export const listItem = definePart({
  name: "list-item",
  group: "text",
  tier: "simple",
  props: { name: text("Points"), text: text(""), emphasis },
  variants: emphases,
  settings: {
    style: "body",
    color: { var: "text2" },
    para: { list: "bullet", spaceAfter: "{part.list-item.spaceAfter}" },
  },
  build: textLayer,
})
