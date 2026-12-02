import { choice, emphasis, emphases, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { directions, lineLayer } from "./line-layer.js"

export const differenceArrow = definePart({
  name: "difference-arrow",
  group: "annotation",
  tier: "simple",
  props: {
    name: text("Difference arrow"),
    from: text(""),
    to: text(""),
    direction: choice(directions, "right"),
    label: filled("8 pp"),
    emphasis,
  },
  variants: emphases,
  settings: {
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    weights: {
      default: "{part.difference-arrow.weight.default}",
      emphasised: "{part.difference-arrow.weight.emphasised}",
      muted: "{part.difference-arrow.weight.muted}",
    },
    head: "triangle",
    route: "straight",
    gap: "{part.difference-arrow.gap}",
  },
  build: (props, look) => lineLayer({ ...props, heads: "both", ends: "clear" }, look),
})
