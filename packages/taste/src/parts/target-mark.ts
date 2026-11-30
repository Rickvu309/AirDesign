import { emphasis, emphases, text } from "../block-props.js"
import { orientation } from "./bar.js"
import { definePart } from "./define-part.js"

export const targetMark = definePart({
  name: "target-mark",
  group: "mark",
  tier: "simple",
  props: { name: text("Target"), emphasis, orientation },
  variants: emphases,
  settings: {
    weight: "{part.target-mark.weight}",
    halo: "{part.target-mark.halo}",
    colors: { mark: "text", halo: "background" },
  },
  build: ({ name, orientation }, { weight, halo, colors }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      box: { x: 0, y: 0, w: weight, h: weight, rotation: 0, flipH: false, flipV: false },
      sizing: orientation === "horizontal" ? { w: "fill", h: "fixed" } : { w: "fixed", h: "fill" },
      radius: 0,
      fills: [{ kind: "solid", color: { var: colors.mark } }],
      strokes: [{ kind: "solid", color: { var: colors.halo } }],
      stroke: { weight: halo, align: "outside", dash: "solid" },
    },
  }),
})
