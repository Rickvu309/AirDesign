import { emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"

export const classifier = definePart({
  name: "classifier",
  group: "container",
  tier: "simple",
  props: { name: text("Classifier"), emphasis },
  variants: emphases,
  settings: {
    weight: "{part.classifier.weight}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, emphasis }, { weight, colors }, children) => ({
    type: "frame",
    name,
    props: {
      strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
      stroke: { weight, align: "inside", dash: "solid" },
    },
    children,
  }),
})
