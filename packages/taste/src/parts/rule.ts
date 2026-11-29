import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"

export const rule = definePart({
  name: "rule",
  group: "container",
  tier: "simple",
  props: { name: text("Rule"), emphasis },
  variants: emphases,
  settings: {
    weights: { default: "{stroke.thin}", emphasised: "{stroke.heavy}", muted: "{stroke.thin}" },
    colors: { default: "text", emphasised: "accent1", muted: "text2" },
    faded: "{opacity.200}",
  },
  build: ({ name, emphasis }, { weights, colors, faded }, content) => ({
    type: "frame",
    name,
    props: {
      strokes: [
        { kind: "solid", color: { var: colors[emphasis] }, ...(emphasis === "emphasised" ? {} : { opacity: faded }) },
      ],
      stroke: { weight: weights[emphasis], align: "inside", dash: "solid", sides: { t: weights[emphasis] } },
    },
    children: content,
  }),
})
