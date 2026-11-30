import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const bigNumber = definePart({
  name: "big-number",
  group: "text",
  tier: "simple",
  props: { name: text("Number"), text: text(""), emphasis, size: choice(["regular", "small"], "regular") },
  variants: emphases,
  settings: { styles: { regular: "bigNumber", small: "heading" }, figures: "tabular" },
  build: ({ size, ...words }, { styles, figures }) => textLayer(words, { style: styles[size], figures }),
})
