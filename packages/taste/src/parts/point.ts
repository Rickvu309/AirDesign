import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const point = definePart({
  name: "point",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Point"),
    emphasis,
    fill: choice(["solid", "ring"], "solid"),
    shape: choice(["circle", "square", "diamond"], "circle"),
    tone: choice(["accent", "ink", "negative"], "accent"),
  },
  variants: emphases,
  settings: {
    diamond: { inset: "{part.point.diamond}", color: { var: "accent1" } },
    size: "{part.point.size}",
    ring: "{part.point.ring}",
    edge: { weight: "{part.point.edge}", color: "background" },
    ink: { color: { var: "text" } },
    alert: { color: { var: "negative" } },
    inks: {
      default: { color: { var: "accent1" } },
      emphasised: { color: { var: "accent1" } },
      muted: { color: "{part.point.muted}" },
    },
  },
  build: ({ name, emphasis, fill, shape, tone }, { size, ring, edge, ink, inks, alert, diamond }) => {
    const paint = tone === "ink" ? ink : tone === "negative" ? alert : inks[emphasis]
    if (shape === "diamond")
      return {
        type: "shape",
        name,
        props: {
          geometry: { kind: "preset", name: "diamond" },
          box: { x: 0, y: 0, w: diamond.inset, h: diamond.inset, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          fills: [{ kind: "solid", color: diamond.color }],
        },
      }
    if (shape === "square")
      return {
        type: "shape",
        name,
        props: { geometry: { kind: "rect" }, radius: 0, fills: [{ kind: "solid", ...paint }] },
      }
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "ellipse" },
        box: { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        ...(fill === "ring"
          ? {
              fills: [],
              strokes: [{ kind: "solid", ...paint }],
              stroke: { weight: ring, align: "inside", dash: "solid" },
            }
          : {
              fills: [{ kind: "solid", ...paint }],
              strokes: [{ kind: "solid", color: { var: edge.color } }],
              stroke: { weight: edge.weight, align: "outside", dash: "solid" },
            }),
      },
    }
  },
})
