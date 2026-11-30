import { choice, emphasis, emphases, portion, text } from "../block-props.js"
import { definePart } from "./define-part.js"

const half = 1 / 2

export const bubble = definePart({
  name: "bubble",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Bubble"),
    share: portion(1, "the bubble's value over the largest value"),
    size: choice(["known", "unknown"], "known"),
    emphasis,
  },
  variants: emphases,
  settings: {
    largest: "{part.bubble.largest}",
    smallest: "{part.bubble.smallest}",
    lit: "accent1",
    muted: { color: "text", opacity: "{part.bubble.faded}" },
    outline: { color: "background", weight: "{part.bubble.outline}" },
    hollow: "{part.bubble.hollow}",
  },
  build: ({ name, share, size, emphasis }, { largest, smallest, lit, muted, outline, hollow }) => {
    const unknown = size === "unknown"
    const reach = unknown ? 0 : Math.sqrt(share) * half
    const color = { var: emphasis === "muted" ? muted.color : lit }
    return {
      type: "frame",
      name,
      props: {
        box: { x: 0, y: 0, w: largest, h: largest, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "plot",
          x: { kind: "linear", min: 0, max: 1 },
          y: { kind: "linear", min: 0, max: 1 },
          padding: { t: 0, r: 0, b: 0, l: 0 },
        },
      },
      children: [
        {
          type: "shape",
          name: `${name} circle`,
          props: {
            geometry: { kind: "ellipse" },
            sizing: { w: "fill", h: "fill", minW: smallest, minH: smallest },
            plot: { x: [half - reach, half + reach], y: [half - reach, half + reach] },
            ...(unknown
              ? {
                  strokes: [{ kind: "solid", color }],
                  stroke: { weight: hollow, align: "inside", dash: "solid" },
                }
              : {
                  fills: [{ kind: "solid", color }],
                  ...(emphasis === "muted" ? { opacity: muted.opacity } : {}),
                  strokes: [{ kind: "solid", color: { var: outline.color } }],
                  stroke: { weight: outline.weight, align: "center", dash: "solid" },
                }),
          },
        },
      ],
    }
  },
})
