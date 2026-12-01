import { emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const panel = definePart({
  name: "panel",
  group: "container",
  tier: "simple",
  props: { name: text("Panel"), title: text("Revenue streams"), emphasis },
  variants: emphases,
  settings: {
    inset: "{part.panel.inset}",
    gap: "{part.panel.gap}",
    radius: "{part.panel.radius}",
    weight: "{part.panel.weight}",
    fill: "background2",
    outline: "accent1",
  },
  build: ({ name, title, emphasis }, { inset, gap, radius, weight, fill, outline }, content) => ({
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap, padding: { t: inset, r: inset, b: inset, l: inset }, align: "top-left" },
      radius,
      fills: [{ kind: "solid", color: { var: fill } }],
      ...(emphasis === "emphasised"
        ? { strokes: [{ kind: "solid", color: { var: outline } }], stroke: { weight, align: "inside", dash: "solid" } }
        : {}),
    },
    children: [
      ...(title.trim() === ""
        ? []
        : [
            textLayer(
              { name: `${name} title`, text: title, emphasis: emphasis === "muted" ? "muted" : "default" },
              { style: "body2", bold: true },
            ),
          ]),
      ...content,
    ],
  }),
})
