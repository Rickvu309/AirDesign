import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"

export const tile = definePart({
  name: "tile",
  group: "container",
  tier: "simple",
  props: { name: text("Tile"), surface: choice(["filled", "clear", "neutral"], "filled"), emphasis },
  variants: emphases,
  settings: {
    neutral: { fill: "background2", weight: "{part.tile.neutral.weight}" },
    fills: { default: "accent1", emphasised: "accent1", muted: "background2" },
  },
  build: ({ name, surface, emphasis }, { fills, neutral }, content) => ({
    type: "frame",
    name,
    props:
      surface === "clear"
        ? {}
        : {
            fills: [{ kind: "solid", color: { var: surface === "neutral" ? neutral.fill : fills[emphasis] } }],
            ...(surface === "neutral"
              ? { strokes: [], stroke: { weight: neutral.weight, align: "inside", dash: "solid" } }
              : {}),
          },
    children: content,
  }),
})
