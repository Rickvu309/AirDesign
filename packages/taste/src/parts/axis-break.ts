import { emphasis, emphases, text } from "../block-props.js"
import { orientation } from "./bar.js"
import { definePart } from "./define-part.js"

export const axisBreak = definePart({
  name: "axis-break",
  group: "scale",
  tier: "simple",
  props: { name: text("Axis break"), orientation, emphasis },
  variants: emphases,
  settings: {
    paths: {
      horizontal: "M0.2 0.875 L0.5 0.125 M0.5 0.875 L0.8 0.125",
      vertical: "M0.125 0.2 L0.875 0.5 M0.125 0.5 L0.875 0.8",
    },
    length: "{part.axis-break.length}",
    span: "{part.axis-break.span}",
    weight: "{part.axis-break.weight}",
    ink: "text",
    surface: "background",
  },
  build: ({ name, orientation }, { paths, length, span, weight, ink, surface }) => ({
    type: "frame",
    name,
    props: {
      box: {
        x: 0,
        y: 0,
        w: orientation === "horizontal" ? length : span,
        h: orientation === "horizontal" ? span : length,
        rotation: 0,
        flipH: false,
        flipV: false,
      },
      sizing: { w: "fixed", h: "fixed" },
      fills: [{ kind: "solid", color: { var: surface } }],
      layout: { mode: "row", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [
      {
        type: "shape",
        name: `${name} slashes`,
        props: {
          sizing: { w: "fill", h: "fill" },
          geometry: { kind: "path", d: paths[orientation] },
          fills: [],
          strokes: [{ kind: "solid", color: { var: ink } }],
          stroke: { weight, align: "center", dash: "solid" },
        },
      },
    ],
  }),
})
