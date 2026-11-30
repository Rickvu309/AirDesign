import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const row = definePart({
  name: "row",
  group: "container",
  tier: "simple",
  props: { name: text("Row"), emphasis },
  variants: emphases,
  settings: {
    weight: "{part.row.weight}",
    inks: {
      default: { color: "{part.row.color}" },
      emphasised: { color: { var: "accent1" } },
      muted: { color: "{part.row.color}", opacity: "{part.row.faded}" },
    },
  },
  build: ({ name, emphasis }, { weight, inks }, content) => ({
    type: "frame",
    name,
    props: {
      strokes: [{ kind: "solid", ...inks[emphasis] }],
      stroke: { weight, align: "inside", dash: "solid", sides: { b: weight } },
    },
    children: content,
  }),
})
