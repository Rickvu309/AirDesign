import { choice, emphasis, emphases, filled, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { directions, lineLayer } from "../line-layer.js"

export const growthArrow = definePart({
  name: "growth-arrow",
  group: "annotation",
  tier: "simple",
  props: {
    name: text("Growth arrow"),
    from: text(""),
    to: text(""),
    direction: choice(directions, "right"),
    label: filled("+12%"),
    emphasis,
  },
  variants: emphases,
  settings: {
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    weights: {
      default: "{part.growth-arrow.weight.default}",
      emphasised: "{part.growth-arrow.weight.emphasised}",
      muted: "{part.growth-arrow.weight.muted}",
    },
    head: "triangle",
    route: "straight",
    gap: "{part.growth-arrow.gap}",
  },
  build: (props, look) => lineLayer({ ...props, ends: "clear" }, look),
})
