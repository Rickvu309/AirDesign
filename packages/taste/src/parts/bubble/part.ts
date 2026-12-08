import { choice, emphasis, emphases, portion, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { originBox, plotFrame } from "../../block-tree.js"

const half = 1 / 2

export const bubble = definePart({
  name: "bubble",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Bubble"),
    share: portion(1, "the bubble's value over the largest value"),
    size: choice(["known", "unknown"], "known"),
    look: choice(["chart", "map"], "chart"),
    emphasis,
  },
  variants: emphases,
  settings: {
    map: {
      fill: "{part.bubble.map.fill}",
      opacity: "{part.bubble.map.opacity}",
      edge: "{part.bubble.map.edge}",
      weight: "{part.bubble.outline}",
    },
    largest: "{part.bubble.largest}",
    smallest: "{part.bubble.smallest}",
    lit: "accent1",
    muted: { color: "text", opacity: "{part.bubble.faded}" },
    outline: { color: "background", weight: "{part.bubble.outline}" },
    hollow: "{part.bubble.hollow}",
  },
  build: ({ name, share, size, emphasis, look }, settings) => {
    const { lit, muted, outline, hollow, map, largest, smallest } = settings
    const mapped = look === "map"
    const unknown = size === "unknown"
    const reach = unknown ? 0 : Math.sqrt(share) * half
    const color = { var: emphasis === "muted" ? muted.color : lit }
    return plotFrame(
      name,
      {
        box: originBox(largest, largest),
        sizing: { w: "fixed", h: "fixed" },
        x: { kind: "linear", min: 0, max: 1 },
        y: { kind: "linear", min: 0, max: 1 },
      },
      [
        {
          type: "shape",
          name: `${name} circle`,
          props: {
            geometry: { kind: "ellipse" },
            sizing: { w: "fill", h: "fill", minW: smallest, minH: smallest },
            plot: { x: [half - reach, half + reach], y: [half - reach, half + reach] },
            ...(unknown
              ? {
                  strokes: [{ kind: "solid", color: mapped ? map.edge : color }],
                  stroke: { weight: hollow, align: "inside", dash: "solid" },
                }
              : {
                  fills: [
                    { kind: "solid", color: mapped ? map.fill : color, ...(mapped ? { opacity: map.opacity } : {}) },
                  ],
                  ...(!mapped && emphasis === "muted" ? { opacity: muted.opacity } : {}),
                  strokes: [{ kind: "solid", color: mapped ? map.edge : { var: outline.color } }],
                  stroke: { weight: mapped ? map.weight : outline.weight, align: "center", dash: "solid" },
                }),
          },
        },
      ],
    )
  },
})
