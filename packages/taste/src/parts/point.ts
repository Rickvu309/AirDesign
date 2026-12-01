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
    tone: choice(["accent", "ink", "negative"], "accent"),
  },
  variants: emphases,
  settings: {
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
  build: ({ name, emphasis, fill, tone }, { size, ring, edge, ink, inks, alert }) => {
    const paint = tone === "ink" ? ink : tone === "negative" ? alert : inks[emphasis]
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
