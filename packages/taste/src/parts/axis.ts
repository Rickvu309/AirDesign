import { choice, emphasis, emphases, text } from "../block-props.js"
import { type LayoutFrame, markPart, type PartNode } from "../block-tree.js"
import { definePart } from "./define-part.js"
import { aligns } from "./text-layer.js"

const at = (w: `{${string}}` | 0, h: `{${string}}` | 0) => ({
  x: 0,
  y: 0,
  w,
  h,
  rotation: 0,
  flipH: false,
  flipV: false,
})
const flat = { t: 0, r: 0, b: 0, l: 0 }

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
  settings: { arrow: "{part.axis.arrow}", weight: "{part.axis.weight}", color: "text2" },
  build: ({ name, direction, treatment, text, align, fit }, { arrow, weight, color }, kit): LayoutFrame | PartNode => {
    if (treatment === "ordinal")
      return kit.part("label", { name, text, align, fit, size: "caption", emphasis: "muted" })
    const fills = [{ kind: "solid" as const, color: { var: color } }]
    if (direction === "up")
      return {
        type: "frame",
        name,
        props: {
          box: at(arrow, 0),
          sizing: { w: "fixed", h: "fill" },
          layout: { mode: "column", gap: 0, padding: flat, align: "top-center" },
        },
        children: [
          kit.part("arrow", { name: "Y head", treatment: "axis-head", direction }),
          markPart({
            type: "shape",
            name: "Y line",
            props: { geometry: { kind: "rect" }, box: at(weight, 0), sizing: { w: "fixed", h: "fill" }, fills },
          }),
        ],
      }
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", gap: 0, padding: flat, align: "center-left" },
      },
      children: [
        markPart({
          type: "shape",
          name: "Corner",
          props: {
            geometry: { kind: "path", d: "M0.4375 0 L0.5625 0 L0.5625 0.4375 L1 0.4375 L1 0.5625 L0.4375 0.5625 Z" },
            box: at(arrow, arrow),
            sizing: { w: "fixed", h: "fixed" },
            fills,
          },
        }),
        {
          type: "frame",
          name: "X track",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
          },
          children: [
            markPart({
              type: "shape",
              name: "X line",
              props: { geometry: { kind: "rect" }, box: at(0, weight), sizing: { w: "fill", h: "fixed" }, fills },
            }),
          ],
        },
        kit.part("arrow", { name: "X head", treatment: "axis-head", direction }),
      ],
    }
  },
})
