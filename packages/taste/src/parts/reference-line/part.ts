import { choice, emphasis, emphases, text } from "../../block-props.js"
import { orientation } from "../orientation.js"
import { definePart } from "../define-part.js"
import { filledLine } from "../filled-line.js"

export const referenceLine = definePart({
  name: "reference-line",
  group: "scale",
  tier: "simple",
  props: { name: text("Reference line"), emphasis, orientation, treatment: choice(["baseline", "axis"], "baseline") },
  variants: emphases,
  settings: {
    weight: "{part.reference-line.weight}",
    axisInk: "text2",
    colors: { default: "text", emphasised: "accent1", muted: "text" },
    opacities: { default: "{part.reference-line.faded.default}", muted: "{part.reference-line.faded.muted}" },
  },
  build: ({ name, emphasis, orientation, treatment }, { weight, colors, opacities, axisInk }) =>
    filledLine(
      { name, orientation },
      {
        weight,
        color: { var: treatment === "axis" ? axisInk : colors[emphasis] },
        opacity: treatment === "axis" || emphasis === "emphasised" ? undefined : opacities[emphasis],
      },
    ),
})
