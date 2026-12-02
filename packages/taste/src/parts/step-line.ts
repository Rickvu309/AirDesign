import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const stepLine = definePart({
  name: "step-line",
  group: "connector",
  tier: "simple",
  props: { name: text("Step line"), emphasis },
  variants: emphases,
  settings: {
    weight: "{part.step-line.weight}",
    colors: { default: { var: "text" }, emphasised: "{part.step-line.color.emphasised}", muted: { var: "text" } },
    opacities: {
      default: "{part.step-line.faded}",
      emphasised: "{part.step-line.opacity.emphasised}",
      muted: "{part.step-line.faded.muted}",
    },
  },
  build: ({ name, emphasis }, { weight, colors, opacities }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      box: { x: 0, y: 0, w: weight, h: weight, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fill", h: "fixed" },
      radius: 0,
      fills: [{ kind: "solid", color: colors[emphasis] }],
      opacity: opacities[emphasis],
    },
  }),
})
