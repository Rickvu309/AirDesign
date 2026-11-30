import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { aligns, textLayer } from "./text-layer.js"

export const caption = definePart({
  name: "caption",
  group: "text",
  tier: "simple",
  props: { name: text("Caption"), text: text(""), emphasis, align: choice(aligns, "left") },
  variants: emphases,
  settings: { style: "body2", color: { var: "text2" } },
  build: textLayer,
})
