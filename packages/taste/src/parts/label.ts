import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"
import { textLayer } from "./text-layer.js"

export const label = definePart({
  name: "label",
  group: "text",
  tier: "simple",
  props: { name: text("Label"), text: text(""), emphasis },
  variants: emphases,
  settings: { style: "body" },
  build: textLayer,
})
