import { choice, emphasis, emphases, text } from "../block-props.js"
import { orientation } from "./bar.js"
import { definePart } from "./define-part.js"
import { filledLine } from "./filled-line.js"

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
  build: ({ name, orientation, tone }, { weight, colors, faded }) =>
    filledLine(
      { name, orientation },
      { weight, color: { var: colors[tone] }, opacity: tone === "ink" ? faded : undefined },
    ),
})
