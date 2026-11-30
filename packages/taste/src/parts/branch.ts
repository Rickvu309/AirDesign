import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { directions, lineLayer } from "./line-layer.js"

export const branch = definePart({
  name: "branch",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Branch"),
    from: text(""),
    to: text(""),
    direction: choice(directions, "right"),
    emphasis,
    label: text(""),
  },
  variants: emphases,
  settings: {
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    weights: {
      default: "{part.branch.weight.default}",
      emphasised: "{part.branch.weight.emphasised}",
      muted: "{part.branch.weight.muted}",
    },
    head: "none",
  },
  build: lineLayer,
})
