import { choice, emphasis, emphases, points, text } from "../../block-props.js"
import { orientation } from "../orientation.js"
import { definePart } from "../define-part.js"
import { filledLine } from "../filled-line.js"
import { linePath } from "../line-path.js"

export const gridline = definePart({
  name: "gridline",
  group: "scale",
  tier: "simple",
  props: { name: text("Gridline"), emphasis, orientation, tone: choice(["ink", "gap"], "ink"), points: points() },
  variants: emphases,
  settings: {
    weight: "{part.gridline.weight}",
    colors: { ink: "text", gap: "background" },
    faded: "{part.gridline.faded}",
  },
  build: ({ name, orientation, tone, points }, { weight, colors, faded }) => {
    const color = { var: colors[tone] }
    const opacity = tone === "ink" ? faded : undefined
    if (points.length === 0) return filledLine({ name, orientation }, { weight, color, opacity })

    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "path", d: linePath(points) },
        fills: [],
        strokes: [{ kind: "solid", color }],
        stroke: { weight, align: "center", dash: "solid" },
        ...(opacity === undefined ? {} : { opacity }),
      },
    }
  },
})
