import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { originBox } from "../../tree/index.js"

export const bracket = definePart({
  name: "bracket",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Bracket"),
    emphasis,
    orientation: choice(["vertical", "horizontal"], "vertical"),
    opens: choice(["left", "right"], "left"),
  },
  variants: emphases,
  settings: {
    width: "{part.bracket.width}",
    weight: "{part.bracket.weight}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, emphasis, orientation, opens }, { width, weight, colors }) => ({
    type: "shape",
    name,
    props: {
      geometry: {
        kind: "path",
        d:
          orientation === "horizontal"
            ? "M0 1 L0 0 L1 0 L1 1"
            : opens === "left"
              ? "M0 0 L1 0 L1 1 L0 1"
              : "M1 0 L0 0 L0 1 L1 1",
      },
      box: orientation === "vertical" ? originBox(width, 0) : originBox(0, width),
      sizing: orientation === "vertical" ? { w: "fixed", h: "fill" } : { w: "fill", h: "fixed" },
      strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
      stroke: { weight, align: "center", dash: "solid" },
    },
  }),
})
