import { choice, emphasis, emphases, text } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"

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
  tier: "simple",
  props: { name: text("Axis"), direction: choice(["up", "right"], "right"), emphasis },
  variants: emphases,
  settings: { arrow: "{part.axis.arrow}", weight: "{part.axis.weight}", color: "text2" },
  build: ({ name, direction }, { arrow, weight, color }): TemplateNode => {
    const fills = [{ kind: "solid" as const, color: { var: color } }]
    const head = (letter: string, d: string) => ({
      type: "shape" as const,
      name: `${letter} head`,
      props: {
        geometry: { kind: "path" as const, d },
        box: at(arrow, arrow),
        sizing: { w: "fixed", h: "fixed" } as const,
        fills,
      },
    })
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
          head("Y", "M0 1 L0.5 0 L1 1 Z"),
          {
            type: "shape",
            name: "Y line",
            props: { geometry: { kind: "rect" }, box: at(weight, 0), sizing: { w: "fixed", h: "fill" }, fills },
          },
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
        {
          type: "shape",
          name: "Corner",
          props: {
            geometry: { kind: "path", d: "M0.4375 0 L0.5625 0 L0.5625 0.4375 L1 0.4375 L1 0.5625 L0.4375 0.5625 Z" },
            box: at(arrow, arrow),
            sizing: { w: "fixed", h: "fixed" },
            fills,
          },
        },
        {
          type: "frame",
          name: "X track",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
          },
          children: [
            {
              type: "shape",
              name: "X line",
              props: { geometry: { kind: "rect" }, box: at(0, weight), sizing: { w: "fill", h: "fixed" }, fills },
            },
          ],
        },
        head("X", "M0 0 L1 0.5 L0 1 Z"),
      ],
    }
  },
})
