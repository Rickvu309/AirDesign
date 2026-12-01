import { emphasis, emphases, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const lifeline = definePart({
  name: "lifeline",
  group: "connector",
  tier: "simple",
  props: { name: text("Lifeline"), participant: filled("Checkout"), emphasis },
  variants: emphases,
  settings: {
    width: "{part.lifeline.width}",
    length: "{part.lifeline.length}",
    inset: "{part.lifeline.inset}",
    radius: "{part.lifeline.radius}",
    weight: "{part.lifeline.weight}",
    fill: "background2",
    accent: "accent1",
    onAccent: "background",
    line: "text2",
  },
  build: ({ name, participant, emphasis }, { width, length, inset, radius, weight, fill, accent, onAccent, line }) => {
    const focused = emphasis === "emphasised"
    const head = textLayer(
      {
        name: `${name} head`,
        text: participant,
        align: "center",
        emphasis: emphasis === "muted" ? "muted" : "default",
      },
      { style: "body2", bold: true, inset, color: { var: focused ? onAccent : "text" } },
    )
    return {
      type: "frame",
      name,
      props: {
        box: { x: 0, y: 0, w: width, h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-center" },
      },
      children: [
        {
          ...head,
          props: { ...head.props, radius, fills: [{ kind: "solid", color: { var: focused ? accent : fill } }] },
        },
        {
          type: "shape",
          name: `${name} line`,
          props: {
            geometry: { kind: "path", d: "M0.5 0L0.5 1" },
            box: { x: 0, y: 0, w: weight, h: length, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "fill", minH: length },
            strokes: [{ kind: "solid", color: { var: focused ? accent : line } }],
            stroke: { weight, align: "center", dash: "dash" },
          },
        },
      ],
    }
  },
})
