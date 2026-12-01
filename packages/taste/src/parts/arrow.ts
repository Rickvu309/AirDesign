import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { directions, lineEnds, lineLayer } from "./line-layer.js"

export const arrow = definePart({
  name: "arrow",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Arrow"),
    from: text(""),
    to: text(""),
    direction: choice(directions, "right"),
    emphasis,
    heads: choice(["one", "both"], "one"),
    label: text(""),
    ends: choice(lineEnds, "touch"),
  },
  variants: emphases,
  settings: {
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    weights: {
      default: "{part.arrow.weight.default}",
      emphasised: "{part.arrow.weight.emphasised}",
      muted: "{part.arrow.weight.muted}",
    },
    head: "triangle",
    gap: "{part.arrow.gap}",
  },
  build: lineLayer,
})
