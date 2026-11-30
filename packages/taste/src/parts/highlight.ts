import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const highlight = definePart({
  name: "highlight",
  group: "annotation",
  tier: "simple",
  props: {
    name: text("Highlight"),
    look: choice(["fill", "ring"], "fill"),
    round: choice(["all", "top", "bottom", "none"], "all"),
    emphasis,
  },
  variants: emphases,
  settings: {
    fill: "background2",
    ring: "accent1",
    weight: "{part.highlight.weight}",
    radius: "{part.highlight.radius}",
  },
  build: ({ name, look, round }, { fill, ring, weight, radius }) => {
    const top = round === "all" || round === "top" ? radius : 0
    const bottom = round === "all" || round === "bottom" ? radius : 0
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        sizing: { w: "fill", h: "fill" },
        radius: [top, top, bottom, bottom],
        fills: look === "fill" ? [{ kind: "solid", color: { var: fill } }] : [],
        strokes: look === "ring" ? [{ kind: "solid", color: { var: ring } }] : [],
        stroke: { weight, align: "inside", dash: "solid" },
      },
    }
  },
})
