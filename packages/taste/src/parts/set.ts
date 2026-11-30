import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const set = definePart({
  name: "set",
  group: "container",
  tier: "simple",
  props: { name: text("Set"), emphasis },
  variants: emphases,
  settings: {
    size: "{part.set.size}",
    radius: "{part.set.radius}",
    tints: {
      default: { color: "accent1", opacity: "{part.set.tint}" },
      emphasised: { color: "accent1", opacity: "{part.set.tint.emphasised}" },
      muted: { color: "text2", opacity: "{part.set.tint.muted}" },
    },
    weights: {
      default: "{part.set.weight}",
      emphasised: "{part.set.weight.emphasised}",
      muted: "{part.set.weight}",
    },
  },
  build: ({ name, emphasis }, { size, radius, tints, weights }, content) => {
    const { color, opacity } = tints[emphasis]
    return {
      type: "frame",
      name,
      props: {
        box: { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        radius,
        fills: [{ kind: "solid", color: { var: color }, opacity }],
        strokes: [{ kind: "solid", color: { var: color } }],
        stroke: { weight: weights[emphasis], align: "inside", dash: "solid" },
      },
      children: content,
    }
  },
})
