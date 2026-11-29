import { emphasis, emphases, text } from "../block-props.js"
import { beside, side } from "./beside.js"
import { definePart } from "./definition.js"
import { textBeside } from "./text-layer.js"

export const valueLabel = definePart({
  name: "value-label",
  group: "text",
  tier: "simple",
  props: { name: text("Value"), text: text(""), emphasis, side: side("right") },
  variants: emphases,
  settings: { style: "caption", gap: "{part.value-label.gap}" },
  build: ({ name, text, emphasis, side }, { style, gap }) =>
    textBeside(
      { name, text, emphasis: emphasis === "muted" ? "muted" : "default" },
      { style, bold: emphasis === "emphasised" },
      { ...beside(side, gap), hug: true },
    ),
})
