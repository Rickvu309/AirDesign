import settings from "../../files/variables/by-part/target-mark.json" with { type: "json" }
import { choice, emphasis, emphases, fraction, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { pointOn } from "./slice.js"

export const targetMark = definePart({
  name: "target-mark",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Target"),
    emphasis,
    orientation: choice(["horizontal", "vertical", "radial"], "horizontal"),
    at: fraction(0),
    hole: fraction(0),
  },
  variants: emphases,
  settings: {
    weight: "{part.target-mark.weight}",
    halo: "{part.target-mark.halo}",
    reach: settings["part.target-mark.radial.reach"],
    colors: { mark: "text", halo: "background" },
  },
  build: ({ name, orientation, at, hole }, { weight, halo, reach, colors }) =>
    orientation === "radial"
      ? {
          type: "shape",
          name,
          props: {
            geometry: {
              kind: "path",
              d: `M${pointOn("half", at, hole - reach)} L${pointOn("half", at, 1 + reach)}`,
            },
            sizing: { w: "fill", h: "fill" },
            fills: [],
            strokes: [{ kind: "solid", color: { var: colors.mark } }],
            stroke: { weight, align: "center", dash: "solid" },
          },
        }
      : {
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
        },
})
