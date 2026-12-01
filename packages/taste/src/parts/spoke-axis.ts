import { choice, emphasis, emphases, filled, fraction, text } from "../block-props.js"
import { beside } from "./beside.js"
import { definePart } from "./define-part.js"
import { textBeside } from "./text-layer.js"

const centre = 1 / 2
const unit = { kind: "linear", min: 0, max: 1 } as const

export const spokeAxis = definePart({
  name: "spoke-axis",
  group: "scale",
  tier: "simple",
  props: {
    name: text("Spoke axis"),
    text: filled("Coverage", "the criterion named at the end of the spoke"),
    x: fraction(centre),
    y: fraction(0.25),
    side: choice(["left", "right", "above", "below"], "above"),
    emphasis,
  },
  variants: emphases,
  settings: {
    weight: "{part.spoke-axis.weight}",
    gap: "{part.spoke-axis.gap}",
    ink: "text2",
    style: "caption",
  },
  build: ({ name, text, x, y, side, emphasis }, { weight, gap, ink, style }) => {
    const place = beside(side, gap)
    const label = textBeside({ name: `${name} label`, text, emphasis }, { style }, { ...place, hug: true })
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "fill" },
        layout: { mode: "plot", x: unit, y: unit, padding: { t: 0, r: 0, b: 0, l: 0 } },
      },
      children: [
        {
          type: "shape",
          name: `${name} line`,
          props: {
            geometry: { kind: "path", d: `M${centre} ${centre} L${x} ${y}` },
            sizing: { w: "fill", h: "fill" },
            fills: [],
            strokes: [{ kind: "solid", color: { var: ink } }],
            stroke: { weight, align: "center", dash: "solid" },
          },
        },
        { ...label, props: { ...label.props, plot: { ...place.plot, x, y: 1 - y } } },
      ],
    }
  },
})
