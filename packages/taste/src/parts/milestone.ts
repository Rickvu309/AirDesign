import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const reached = ["done", "planned"] as const
export const markerShapes = ["dot", "diamond"] as const
export const markerSizes = ["small", "large"] as const

export const milestone = definePart({
  name: "milestone",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Marker"),
    state: choice(reached, "done"),
    shape: choice(markerShapes, "dot"),
    size: choice(markerSizes, "small"),
    emphasis,
  },
  variants: emphases,
  settings: {
    sizes: { small: "{part.milestone.size}", large: "{part.milestone.large}" },
    weight: "{part.milestone.weight}",
    fills: { default: "text", emphasised: "accent1", muted: "text2" },
    behind: "background",
    geometries: { dot: { kind: "ellipse" }, diamond: { kind: "preset", name: "diamond" } },
  },
  build: ({ name, state, shape, size, emphasis }, { sizes, weight, fills, behind, geometries }) => ({
    type: "shape",
    name,
    props: {
      geometry: geometries[shape],
      box: { x: 0, y: 0, w: sizes[size], h: sizes[size], rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
      ...(state === "planned"
        ? {
            fills: [{ kind: "solid", color: { var: behind } }],
            strokes: [{ kind: "solid", color: { var: fills[emphasis] } }],
            stroke: { weight, align: "inside", dash: "solid" },
          }
        : { fills: [{ kind: "solid", color: { var: fills[emphasis] } }] }),
    },
  }),
})
