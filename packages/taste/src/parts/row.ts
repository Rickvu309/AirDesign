import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"

export const row = definePart({
  name: "row",
  group: "container",
  tier: "simple",
  props: { name: text("Row"), emphasis },
  variants: emphases,
  settings: {
    weight: "{part.row.weight}",
    faded: "{part.row.faded}",
    colors: { default: "text", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, emphasis }, { weight, faded, colors }, content) => ({
    type: "frame",
    name,
    props: {
      strokes: [{ kind: "solid", color: { var: colors[emphasis] }, opacity: faded }],
      stroke: { weight, align: "inside", dash: "solid", sides: { b: weight } },
    },
    children: content,
  }),
})
