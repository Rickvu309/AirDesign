import { choice, emphasis, emphases, text } from "../block-props.js"
import { orientation } from "./bar.js"
import { definePart } from "./define-part.js"

export const gridline = definePart({
  name: "gridline",
  group: "scale",
  tier: "simple",
  props: { name: text("Gridline"), emphasis, orientation, tone: choice(["ink", "gap"], "ink") },
  variants: emphases,
  settings: {
    weight: "{part.gridline.weight}",
    colors: { ink: "text", gap: "background" },
    faded: "{part.gridline.faded}",
  },
  build: ({ name, orientation, tone }, { weight, colors, faded }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      box: { x: 0, y: 0, w: weight, h: weight, rotation: 0, flipH: false, flipV: false },
      sizing: orientation === "horizontal" ? { w: "fill", h: "fixed" } : { w: "fixed", h: "fill" },
      radius: 0,
      fills: [{ kind: "solid", color: { var: colors[tone] } }],
      ...(tone === "ink" ? { opacity: faded } : {}),
    },
  }),
})
