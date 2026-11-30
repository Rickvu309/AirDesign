import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const card = definePart({
  name: "card",
  group: "container",
  tier: "simple",
  props: { name: text("Card"), emphasis, corners: choice(["square", "round"], "square") },
  variants: emphases,
  settings: { fill: "background2", outline: "accent1", weight: "{part.card.weight}", radius: "{part.card.radius}" },
  build: ({ name, emphasis, corners }, { fill, outline, weight, radius }, content) => ({
    type: "frame",
    name,
    props: {
      ...(corners === "round" ? { radius } : {}),
      fills: [{ kind: "solid", color: { var: fill } }],
      strokes: emphasis === "emphasised" ? [{ kind: "solid", color: { var: outline } }] : [],
      stroke: { weight, align: "inside", dash: "solid" },
    },
    children: content,
  }),
})
