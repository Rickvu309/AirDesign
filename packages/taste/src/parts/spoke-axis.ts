import { choice, emphasis, emphases, filled, fraction, reference, text } from "../block-props.js"
import { beside } from "./beside.js"
import { definePart } from "./define-part.js"
import { textBeside } from "./text-layer.js"

const centre = 1 / 2
const anchor = { sizing: { w: "fixed", h: "fixed" } } as const
const layerNamed = (name: string) => name as never
const unit = { kind: "linear", min: 0, max: 1 } as const
const plotBox = {
  sizing: { w: "fill", h: "fill" },
  layout: { mode: "plot", x: unit, y: unit, padding: { t: 0, r: 0, b: 0, l: 0 } },
} as const

export const spokeAxis = definePart({
  name: "spoke-axis",
  group: "scale",
  tier: "simple",
  props: {
    name: text("Spoke axis"),
    text: filled("Coverage", "the criterion named at the end of the spoke"),
    x: fraction(centre),
    y: fraction(0.25),
    labelX: reference(null, "label anchor across the plot, or null to use the spoke endpoint"),
    labelY: reference(null, "label anchor down the plot, or null to use the spoke endpoint"),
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
  build: ({ name, text, x, y, labelX, labelY, side, emphasis }, { weight, gap, ink, style }) => {
    const place = beside(side, gap)
    const label = textBeside({ name: `${name} label`, text, emphasis }, { style }, { ...place, hug: true })
    const start = `${name} centre`
    const end = `${name} end`
    return {
      type: "frame",
      name,
      props: plotBox,
      children: [
        {
          type: "frame",
          name: `${name} guide`,
          props: plotBox,
          children: [
            { type: "frame", name: start, props: { ...anchor, plot: { x: centre, y: centre } } },
            { type: "frame", name: end, props: { ...anchor, plot: { x, y: 1 - y } } },
            {
              type: "shape",
              name: `${name} line`,
              props: {
                geometry: {
                  kind: "line",
                  start: { node: layerNamed(start), site: "c" },
                  end: { node: layerNamed(end), site: "c" },
                  route: "straight",
                  arrows: ["none", "none"],
                },
                fills: [],
                strokes: [{ kind: "solid", color: { var: ink } }],
                stroke: { weight, align: "center", dash: "solid" },
              },
            },
          ],
        },
        {
          type: "frame",
          name: `${name} caption`,
          props: plotBox,
          children: [
            { ...label, props: { ...label.props, plot: { ...place.plot, x: labelX ?? x, y: 1 - (labelY ?? y) } } },
          ],
        },
      ],
    }
  },
})
