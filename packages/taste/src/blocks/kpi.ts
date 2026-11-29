import { emphasis, emphases, text } from "../block-props.js"
import { defineBlock } from "./definition.js"

export const kpi = defineBlock({
  name: "kpi",
  need: "Show one number, what it measures, and a target, prior period or peer for comparison.",
  layout: "sequence",
  props: {
    value: text("41%"),
    label: text("Gross margin in the Nordics"),
    reference: text("vs 35% target and 29% in FY25"),
    emphasis,
  },
  variants: emphases,
  build: ({ value, label, reference, emphasis }, kit) => {
    const rule = kit.part("rule")
    return {
      type: "frame",
      name: "KPI",
      props: {
        strokes: rule.props?.strokes ?? [],
        ...(rule.props?.stroke === undefined ? {} : { stroke: rule.props.stroke }),
        box: { x: 0, y: 0, w: "{layout.region.kpi.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "column",
          gap: "{space.100}",
          padding: { t: "{inset.card}", r: 0, b: 0, l: 0 },
          align: "top-left",
        },
      },
      children: [
        kit.part("big-number", { name: "Number", text: value, emphasis }),
        kit.part("label", { name: "Measure", text: label }),
        kit.part("caption", { name: "Reference", text: reference }),
      ],
    }
  },
})
