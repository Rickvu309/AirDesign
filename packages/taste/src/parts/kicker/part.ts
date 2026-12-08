import { emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"

export const kicker = definePart({
  name: "kicker",
  group: "text",
  tier: "simple",
  props: { name: text("Kicker"), text: text(""), emphasis },
  variants: emphases,
  settings: { style: "label", color: { var: "accent1" } },
  build: (words, look) => textLayer(words, words.emphasis === "emphasised" ? { ...look, case: "upper" } : look),
})
