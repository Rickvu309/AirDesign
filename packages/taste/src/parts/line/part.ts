import { choice, emphasis, emphases, points, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { linePath } from "../line-path.js"

export const line = definePart({
  name: "line",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Series"),
    points: points(),
    emphasis,
    dash: choice(["solid", "dash", "dot"], "solid"),
    on: choice(["page", "columns", "emphasis", "comparison"], "page"),
  },
  variants: emphases,
  settings: {
    weights: {
      default: "{part.line.weight.default}",
      emphasised: "{part.line.weight.emphasised}",
      muted: "{part.line.weight.muted}",
    },
    lit: "accent1",
    muted: { color: "text", opacity: "{part.line.faded}" },
    onColumns: { color: "text", weight: "{part.line.weight.onColumns}" },
  },
  build: ({ name, points: track, emphasis, dash, on }, { weights, lit, muted, onColumns }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d: linePath(track) },
      fills: [],
      strokes: [
        {
          kind: "solid",
          color: {
            var:
              on === "comparison" || on === "columns"
                ? onColumns.color
                : on === "emphasis"
                  ? "background"
                  : emphasis === "muted"
                    ? muted.color
                    : lit,
          },
        },
      ],
      stroke: {
        weight: on === "page" || on === "comparison" ? weights[emphasis] : onColumns.weight,
        align: "center",
        dash,
      },
      ...(emphasis === "muted" ? { opacity: muted.opacity } : {}),
    },
  }),
})
