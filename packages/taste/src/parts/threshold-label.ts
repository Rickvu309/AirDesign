import { emphasis, emphases, text } from "../block-props.js"
import { beside, side } from "./beside.js"
import { definePart } from "./definition.js"
import { textBeside } from "./text-layer.js"

export const thresholdLabel = definePart({
  name: "threshold-label",
  group: "annotation",
  tier: "simple",
  props: { name: text("Threshold label"), text: text(""), emphasis, side: side("above") },
  variants: emphases,
  settings: { style: "caption", gap: "{part.threshold-label.gap}" },
  build: ({ name, text, emphasis, side }, { style, gap }) =>
    textBeside(
      { name, text, emphasis: emphasis === "default" ? "muted" : emphasis },
      { style },
      { ...beside(side, gap), hug: true },
    ),
})
