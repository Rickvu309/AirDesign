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
    reach: "{part.target-mark.radial.reach}",
    colors: { mark: "text", halo: "background" },
  },
  build: ({ name, orientation, at, hole }, { weight, halo, reach, colors }, _content, kit) => {
    if (orientation === "radial") {
      const overhang = kit.number(reach)
      return {
        type: "shape",
        name,
        props: {
          geometry: {
            kind: "path",
            d: `M${pointOn("half", at, hole - overhang)} L${pointOn("half", at, 1 + overhang)}`,
          },
          sizing: { w: "fill", h: "fill" },
          fills: [],
          strokes: [{ kind: "solid", color: { var: colors.mark } }],
          stroke: { weight, align: "center", dash: "solid" },
        },
      }
    }
    return {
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
    }
  },
})
