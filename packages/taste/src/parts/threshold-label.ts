import { choice, emphasis, emphases, text } from "../block-props.js"
import { beside, sides } from "./beside.js"
import { definePart } from "./define-part.js"
import { textBeside, textLayer } from "./text-layer.js"

export const thresholdLabel = definePart({
  name: "threshold-label",
  group: "annotation",
  tier: "simple",
  props: { name: text("Threshold label"), text: text(""), emphasis, side: choice(["none", ...sides], "above") },
  variants: emphases,
  settings: { style: "caption", gap: "{part.threshold-label.gap}" },
  build: ({ name, text, emphasis, side }, { style, gap }) => {
    const words = { name, text, emphasis: emphasis === "default" ? "muted" : emphasis } as const
    return side === "none"
      ? textLayer(words, { style })
      : textBeside(words, { style }, { ...beside(side, gap), hug: true })
  },
})
