import { choice, emphasis, emphases, fraction, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { originBox, plotFrame } from "../../block-tree.js"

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
  build: ({ name, share, emphasis, size }, { heights, fills, track }) =>
    plotFrame(
      name,
      {
        box: originBox(0, heights[size]),
        sizing: { w: "fill", h: "fixed" },
        x: { kind: "linear", min: 0, max: 1 },
        y: { kind: "band", count: 1, share: 1 },
      },
      [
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
    ),
})
