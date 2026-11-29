import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"

export const rule = definePart({
  name: "rule",
  group: "container",
  tier: "simple",
  props: { name: text("Rule"), emphasis },
  variants: emphases,
  settings: {
    weight: "{stroke.thin}",
    opacity: "{opacity.200}",
    colors: { default: "text", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, emphasis }, { weight, opacity, colors }) => ({
    type: "frame",
    name,
    props: {
      strokes: [{ kind: "solid", color: { var: colors[emphasis] }, opacity }],
      stroke: { weight, align: "inside", dash: "solid", sides: { t: weight } },
    },
  }),
})
