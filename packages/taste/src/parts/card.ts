import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"

export const card = definePart({
  name: "card",
  group: "container",
  tier: "simple",
  props: { name: text("Card"), emphasis },
  variants: emphases,
  settings: { fill: "background2", outline: "accent1", weight: "{part.card.weight}" },
  build: ({ name, emphasis }, { fill, outline, weight }, content) => ({
    type: "frame",
    name,
    props: {
      fills: [{ kind: "solid", color: { var: fill } }],
      strokes: emphasis === "emphasised" ? [{ kind: "solid", color: { var: outline } }] : [],
      stroke: { weight, align: "inside", dash: "solid" },
    },
    children: content,
  }),
})
