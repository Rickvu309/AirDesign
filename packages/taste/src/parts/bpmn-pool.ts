import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const bpmnPool = definePart({
  name: "bpmn-pool",
  group: "container",
  tier: "simple",
  props: { name: text("Pool"), participant: text("Retailer"), emphasis },
  variants: emphases,
  settings: {
    band: "{part.bpmn-pool.band}",
    inset: "{part.bpmn-pool.inset}",
    weight: "{part.bpmn-pool.weight}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, participant, emphasis }, { band, inset, weight, colors }, children) => {
    const paint = [{ kind: "solid", color: { var: colors[emphasis] } }] as const
    const label = textLayer(
      { name: `${name} participant`, text: participant, emphasis: "default", align: "center" },
      { style: "caption", bold: true, alignV: "center", inset },
    )
    return {
      type: "frame",
      name,
      props: {
        strokes: paint,
        stroke: { weight, align: "inside", dash: "solid" },
        layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: [
        {
          ...label,
          props: {
            ...label.props,
            box: { x: 0, y: 0, w: band, h: 0, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "fill" },
            fills: [{ kind: "solid", color: { var: "background2" } }],
            strokes: paint,
            stroke: { weight, align: "inside", dash: "solid" },
          },
        },
        ...children,
      ],
    }
  },
})
