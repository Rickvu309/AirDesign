import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { stepInks } from "./status-mark.js"

export const track = definePart({
  name: "track",
  group: "scale",
  tier: "simple",
  props: {
    name: text("Track"),
    treatment: choice(["plain", "complete-step", "pending-step"], "plain"),
    emphasis,
  },
  variants: emphases,
  settings: {
    thickness: "{part.track.thickness}",
    stepThickness: "{part.track.stepThickness}",
    radius: "{part.track.radius}",
    colors: { default: "text", emphasised: "accent1", muted: "text2" },
    faded: "{part.track.faded}",
  },
  build: ({ name, emphasis, treatment }, { thickness, stepThickness, radius, colors, faded }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      box: {
        x: 0,
        y: 0,
        w: 0,
        h: treatment === "plain" ? thickness : stepThickness,
        rotation: 0,
        flipH: false,
        flipV: false,
      },
      sizing: { w: "fill", h: "fixed" },
      ...(treatment === "plain" ? { radius } : {}),
      fills: [
        {
          kind: "solid",
          color: {
            var: (treatment === "plain" ? colors : stepInks[treatment === "complete-step" ? "done" : "later"])[
              emphasis
            ],
          },
          ...(treatment === "plain" && emphasis !== "emphasised" ? { opacity: faded } : {}),
        },
      ],
    },
  }),
})
