import { choice, emphasis, emphases, fraction, text } from "../block-props.js"
import { wedge } from "./slice.js"
import { definePart } from "./define-part.js"
import { stepInks } from "./status-mark.js"

export const track = definePart({
  name: "track",
  group: "scale",
  tier: "simple",
  props: {
    name: text("Track"),
    treatment: choice(["plain", "band", "complete-step", "pending-step"], "plain"),
    emphasis,
    shape: choice(["straight", "dial"], "straight"),
    hole: fraction(0),
  },
  variants: emphases,
  settings: {
    band: { thickness: "{part.track.band.thickness}", opacity: "{part.track.band.opacity}" },
    thickness: "{part.track.thickness}",
    stepThickness: "{part.track.stepThickness}",
    radius: "{part.track.radius}",
    colors: { default: "text", emphasised: "accent1", muted: "text2" },
    dial: {
      color: "text",
      opacity: "{part.track.dial.opacity}",
      edge: "background",
      weight: "{part.track.dial.weight}",
    },
    faded: "{part.track.faded}",
  },
  build: (
    { name, emphasis, treatment, shape, hole },
    { thickness, stepThickness, radius, colors, faded, dial, band },
  ) => {
    if (shape === "dial")
      return {
        type: "shape",
        name,
        props: {
          geometry: { kind: "path", d: wedge(0, 1, hole, "half") },
          fills: [{ kind: "solid", color: { var: dial.color }, opacity: dial.opacity }],
          strokes: [{ kind: "solid", color: { var: dial.edge } }],
          stroke: { weight: dial.weight, align: "center", dash: "solid" },
        },
      }
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        box: {
          x: 0,
          y: 0,
          w: 0,
          h: treatment === "band" ? band.thickness : treatment === "plain" ? thickness : stepThickness,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fill", h: "fixed" },
        ...(treatment === "plain" ? { radius } : {}),
        ...(treatment === "band" ? { radius: 0, opacity: band.opacity } : {}),
        fills: [
          {
            kind: "solid",
            color: {
              var: (treatment === "plain" || treatment === "band"
                ? colors
                : stepInks[treatment === "complete-step" ? "done" : "later"]
              )[emphasis],
            },
            ...(treatment === "plain" && emphasis !== "emphasised" ? { opacity: faded } : {}),
          },
        ],
      },
    }
  },
})
