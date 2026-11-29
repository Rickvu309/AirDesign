import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"

export const gridline = definePart({
  name: "gridline",
  group: "scale",
  tier: "simple",
  props: { name: text("Gridline"), emphasis },
  variants: emphases,
  settings: { weight: "{part.gridline.weight}", color: "text", faded: "{part.gridline.faded}" },
  build: ({ name }, { weight, color, faded }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      box: { x: 0, y: 0, w: weight, h: weight, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fill", h: "fixed" },
      radius: 0,
      fills: [{ kind: "solid", color: { var: color } }],
      opacity: faded,
    },
  }),
})
