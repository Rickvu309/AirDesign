import { choice, emphasis, emphases, fraction, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { pointOn } from "../slice/part.js"
import { originBox } from "../../block-tree.js"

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
    colors: { default: "text", emphasised: "accent1", muted: "text2", halo: "background" },
  },
  build: ({ name, emphasis, orientation, at, hole }, { weight, halo, reach, colors }, _content, kit) => {
    const ink = { kind: "solid", color: { var: colors[emphasis] } } as const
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
          strokes: [ink],
          stroke: { weight, align: "center", dash: "solid" },
        },
      }
    }
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        box: originBox(weight, weight),
        sizing: orientation === "horizontal" ? { w: "fill", h: "fixed" } : { w: "fixed", h: "fill" },
        radius: 0,
        fills: [ink],
        ...(emphasis === "default"
          ? {
              strokes: [{ kind: "solid", color: { var: colors.halo } }],
              stroke: { weight: halo, align: "outside", dash: "solid" },
            }
          : {}),
      },
    }
  },
})
