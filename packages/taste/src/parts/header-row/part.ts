import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"

export const headerRow = definePart({
  name: "header-row",
  group: "container",
  tier: "simple",
  props: { name: text("Header"), emphasis, side: choice(["bottom", "top"], "bottom") },
  variants: emphases,
  settings: {
    weights: {
      default: "{part.header-row.weight}",
      emphasised: "{part.header-row.emphasisWeight}",
      muted: "{part.header-row.weight}",
    },
    colors: { default: "text", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, emphasis, side }, { weights, colors }, content) => {
    const weight = weights[emphasis]
    return {
      type: "frame",
      name,
      props: {
        strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
        stroke: { weight, align: "inside", dash: "solid", sides: side === "top" ? { t: weight } : { b: weight } },
      },
      children: content,
    }
  },
})
