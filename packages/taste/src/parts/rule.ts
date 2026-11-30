import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const rule = definePart({
  name: "rule",
  group: "container",
  tier: "simple",
  props: { name: text("Rule"), emphasis },
  variants: emphases,
  settings: {
    weight: {
      default: "{part.rule.weight.default}",
      emphasised: "{part.rule.weight.emphasised}",
      muted: "{part.rule.weight.muted}",
    },
    colors: { default: "text", emphasised: "accent1", muted: "text2" },
    faded: "{part.rule.faded}",
  },
  build: ({ name, emphasis }, { weight, colors, faded }, content) => ({
    type: "frame",
    name,
    props: {
      strokes: [
        { kind: "solid", color: { var: colors[emphasis] }, ...(emphasis === "emphasised" ? {} : { opacity: faded }) },
      ],
      stroke: { weight: weight[emphasis], align: "inside", dash: "solid", sides: { t: weight[emphasis] } },
    },
    children: content,
  }),
})
