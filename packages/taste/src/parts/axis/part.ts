import { choice, emphasis, emphases, text } from "../../block-props.js"
import { type LayoutFrame, type PartNode, columnFrame, rowFrame } from "../../block-tree.js"
import { definePart } from "../define-part.js"
import { aligns } from "../text-layer.js"

const at = (w: `{${string}}` | 0, h: `{${string}}` | 0) => ({
  x: 0,
  y: 0,
  w,
  h,
  rotation: 0,
  flipH: false,
  flipV: false,
})
export const axis = definePart({
  name: "axis",
  group: "scale",
  tier: "compound",
  props: {
    name: text("Axis"),
    direction: choice(["up", "right"], "right"),
    emphasis,
    treatment: choice(["directional", "ordinal"], "directional"),
    text: text(""),
    align: choice(aligns, "center"),
    fit: choice(["wrap", "hug"], "wrap"),
  },
  variants: emphases,
  settings: { arrow: "{part.axis.arrow}", weight: "{part.axis.weight}" },
  build: (
    { name, direction, treatment, text, align, fit, emphasis },
    { arrow, weight },
    kit,
  ): LayoutFrame | PartNode => {
    if (treatment === "ordinal")
      return kit.part("label", { name, text, align, fit, size: "caption", emphasis, figures: "tabular" })
    if (direction === "up")
      return columnFrame(name, { box: at(arrow, 0), sizing: { w: "fixed", h: "fill" }, align: "top-center" }, [
        kit.part("arrow", { name: "Y head", treatment: "axis-head", direction }),
        kit.part(
          "reference-line",
          { name: "Y line", treatment: "axis", orientation: "vertical" },
          { box: at(weight, 0) },
        ),
      ])
    return rowFrame(name, { sizing: { w: "fill", h: "hug" }, align: "center-left" }, [
      kit.part("arrow", { name: "Corner", treatment: "axis-corner" }),
      columnFrame("X track", { sizing: { w: "fill", h: "hug" } }, [
        kit.part("reference-line", { name: "X line", treatment: "axis" }, { box: at(0, weight) }),
      ]),
      kit.part("arrow", { name: "X head", treatment: "axis-head", direction }),
    ])
  },
})
