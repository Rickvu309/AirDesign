import { choice, emphasis, emphases, points, text } from "../block-props.js"
import { definePart } from "./define-part.js"

const pathOf = (track: readonly (readonly [number, number] | null)[]) =>
  track
    .map((point, at) =>
      point === null ? "" : `${at === 0 || track[at - 1] === null ? "M" : "L"}${point[0]} ${point[1]}`,
    )
    .filter((step) => step !== "")
    .join(" ")

export const line = definePart({
  name: "line",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Series"),
    points: points(),
    emphasis,
    dash: choice(["solid", "dash", "dot"], "solid"),
    on: choice(["page", "columns", "emphasis"], "page"),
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
      geometry: { kind: "path", d: pathOf(track) },
      fills: [],
      strokes: [
        {
          kind: "solid",
          color: {
            var:
              on === "emphasis"
                ? "background"
                : on === "columns"
                  ? onColumns.color
                  : emphasis === "muted"
                    ? muted.color
                    : lit,
          },
        },
      ],
      stroke: { weight: on === "page" ? weights[emphasis] : onColumns.weight, align: "center", dash },
      ...(emphasis === "muted" ? { opacity: muted.opacity } : {}),
    },
  }),
})
