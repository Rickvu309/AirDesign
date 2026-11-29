import { emphasis, emphases, points, text } from "../block-props.js"
import { definePart } from "./definition.js"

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
  props: { name: text("Series"), points: points(), emphasis },
  variants: emphases,
  settings: {
    weights: {
      default: "{part.line.weight.default}",
      emphasised: "{part.line.weight.emphasised}",
      muted: "{part.line.weight.muted}",
    },
    lit: "accent1",
    muted: { color: "text", opacity: "{part.line.faded}" },
  },
  build: ({ name, points: track, emphasis }, { weights, lit, muted }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d: pathOf(track) },
      fills: [],
      strokes: [{ kind: "solid", color: { var: emphasis === "muted" ? muted.color : lit } }],
      stroke: { weight: weights[emphasis], align: "center", dash: "solid" },
      ...(emphasis === "muted" ? { opacity: muted.opacity } : {}),
    },
  }),
})
