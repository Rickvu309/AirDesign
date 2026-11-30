import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { directions, lineLayer } from "./line-layer.js"

export const cycleArc = definePart({
  name: "cycle-arc",
  group: "connector",
  tier: "simple",
  props: { name: text("Cycle arc"), from: text(""), to: text(""), direction: choice(directions, "right"), emphasis },
  variants: emphases,
  settings: {
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    weights: {
      default: "{part.cycle-arc.weight.default}",
      emphasised: "{part.cycle-arc.weight.emphasised}",
      muted: "{part.cycle-arc.weight.muted}",
    },
    head: "triangle",
    route: "curve",
  },
  build: lineLayer,
})
