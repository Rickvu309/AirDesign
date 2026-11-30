import { emphasis, emphases, text } from "../block-props.js"
import { orientation } from "./bar.js"
import { definePart } from "./define-part.js"

export const referenceLine = definePart({
  name: "reference-line",
  group: "scale",
  tier: "simple",
  props: { name: text("Reference line"), emphasis, orientation },
  variants: emphases,
  settings: {
    weight: "{part.reference-line.weight}",
    colors: { default: "text", emphasised: "accent1", muted: "text" },
    opacities: { default: "{part.reference-line.faded.default}", muted: "{part.reference-line.faded.muted}" },
  },
  build: ({ name, emphasis, orientation }, { weight, colors, opacities }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      box: { x: 0, y: 0, w: weight, h: weight, rotation: 0, flipH: false, flipV: false },
      sizing: orientation === "horizontal" ? { w: "fill", h: "fixed" } : { w: "fixed", h: "fill" },
      radius: 0,
      fills: [{ kind: "solid", color: { var: colors[emphasis] } }],
      ...(emphasis === "emphasised" ? {} : { opacity: opacities[emphasis] }),
    },
  }),
})
