import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const tile = definePart({
  name: "tile",
  group: "container",
  tier: "simple",
  props: { name: text("Tile"), surface: choice(["filled", "clear", "neutral"], "filled"), emphasis, title: text("") },
  variants: emphases,
  settings: {
    neutral: { fill: "background2", weight: "{part.tile.neutral.weight}" },
    fills: { default: "accent1", emphasised: "accent1", muted: "background2" },
  },
  build: ({ name, surface, emphasis, title }, { fills, neutral }, content, kit) =>
    title.trim() !== ""
      ? kit.part("titled-box", { name, title, size: "small", emphasis }, { children: content })
      : {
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
        },
})
