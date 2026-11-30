import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const bracket = definePart({
  name: "bracket",
  group: "connector",
  tier: "simple",
  props: { name: text("Bracket"), emphasis },
  variants: emphases,
  settings: {
    width: "{part.bracket.width}",
    weight: "{part.bracket.weight}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, emphasis }, { width, weight, colors }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d: "M0 0 L1 0 L1 1 L0 1" },
      box: { x: 0, y: 0, w: width, h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fill" },
      strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
      stroke: { weight, align: "center", dash: "solid" },
    },
  }),
})
