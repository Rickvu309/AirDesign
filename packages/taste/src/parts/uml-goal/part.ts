import { emphasis, emphases, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"

export const umlGoal = definePart({
  name: "uml-goal",
  group: "mark",
  tier: "simple",
  props: { name: text("Goal"), text: text("Make a payment"), emphasis },
  variants: emphases,
  settings: {
    w: "{part.uml-goal.w}",
    h: "{part.uml-goal.h}",
    weights: {
      default: "{part.uml-goal.weight}",
      emphasised: "{part.uml-goal.weight.emphasised}",
      muted: "{part.uml-goal.weight}",
    },
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, text, emphasis }, { w, h, weights, colors }) => {
    const label = textLayer(
      { name, text, emphasis: emphasis === "muted" ? "muted" : "default", align: "center" },
      emphasis === "emphasised"
        ? { style: "body2", bold: true, alignV: "center" }
        : { style: "body2", alignV: "center" },
    )
    const words = label.props?.text
    if (typeof words !== "object") throw new Error("uml-goal: its name draws as text")
    return {
      ...label,
      props: {
        ...label.props,
        box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        geometry: { kind: "ellipse" },
        fills: [{ kind: "solid", color: { var: "background" } }],
        strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
        stroke: { weight: weights[emphasis], align: "inside", dash: "solid" },
        text: { ...words, resize: "fixed" },
      },
    }
  },
})
