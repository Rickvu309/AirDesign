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
    treatment: choice(["arrow", "span"], "arrow"),
    tone: choice(["positive", "negative"], "positive"),
    label: filled("8 pp"),
    emphasis,
  },
  variants: emphases,
  settings: {
    span: { positive: "positive", negative: "negative" },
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
  build: ({ treatment, tone, ...props }, look) =>
    treatment === "span"
      ? {
          type: "shape",
          name: props.name,
          props: {
            geometry: { kind: "rect" },
            sizing: { w: "fixed", h: "fill" },
            radius: 0,
            fills: [{ kind: "solid", color: { var: look.span[tone] } }],
          },
        }
      : lineLayer({ ...props, heads: "both", ends: "clear" }, look),
})
