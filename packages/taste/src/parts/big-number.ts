import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"
import { textLayer } from "./text-layer.js"

export const bigNumber = definePart({
  name: "big-number",
  group: "text",
  tier: "simple",
  props: { name: text("Number"), text: text(""), emphasis },
  variants: emphases,
  settings: { style: "bigNumber", figures: "tabular" },
  build: textLayer,
})
