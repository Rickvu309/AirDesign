import { choice, emphasis, emphases, fraction, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const progressBar = definePart({
  name: "progress-bar",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Bar"),
    share: fraction(0.5),
    emphasis,
    size: choice(["regular", "small", "thin"], "regular"),
  },
  variants: emphases,
  settings: {
    heights: {
      regular: "{part.progress-bar.height}",
      small: "{part.progress-bar.height.small}",
      thin: "{part.progress-bar.height.thin}",
    },
    fills: { default: "text", emphasised: "accent1", muted: "text2" },
    track: "background2",
  },
  build: ({ name, share, emphasis, size }, { heights, fills, track }) => ({
    type: "frame",
    name,
    props: {
      box: { x: 0, y: 0, w: 0, h: heights[size], rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fill", h: "fixed" },
      layout: {
        mode: "plot",
        x: { kind: "linear", min: 0, max: 1 },
        y: { kind: "band", count: 1, share: 1 },
        padding: { t: 0, r: 0, b: 0, l: 0 },
      },
    },
    children: [
      {
        type: "shape",
        name: "Share",
        props: {
          geometry: { kind: "rect" },
          plot: { x: [0, share] as const },
          fills: [{ kind: "solid", color: { var: fills[emphasis] } }],
        },
      },
      {
        type: "shape",
        name: "Rest",
        props: {
          geometry: { kind: "rect" },
          plot: { x: [share, 1] as const },
          fills: [{ kind: "solid", color: { var: track } }],
        },
      },
    ],
  }),
})
