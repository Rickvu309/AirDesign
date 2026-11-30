import { choice, emphasis, emphases, points, reference, text } from "../block-props.js"
import { definePart } from "./define-part.js"

const up = (down: number) => 1 - down

export const sparkline = definePart({
  name: "sparkline",
  group: "mark",
  tier: "compound",
  props: {
    name: text("Trend"),
    points: points(),
    reference: reference(null, "a level from 0 to 1 down the box to mark with a line, or null for none"),
    size: choice(["regular", "small", "word"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    sizes: {
      regular: { w: 0, h: "{part.sparkline.height}", sizing: { w: "fill", h: "fixed" } },
      small: { w: 0, h: "{part.sparkline.height.small}", sizing: { w: "fill", h: "fixed" } },
      word: { w: "{part.sparkline.word.width}", h: "{part.sparkline.word.height}", sizing: { w: "fixed", h: "fixed" } },
    },
  },
  build: ({ name, points: track, reference, size, emphasis }, { sizes }, kit) => {
    const { w, h, sizing } = sizes[size]
    const at = track.findLastIndex((point) => point !== null)
    const latest = at === -1 ? undefined : track[at]!
    return {
      type: "frame",
      name,
      props: {
        box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
        sizing,
        layout: {
          mode: "plot",
          x: { kind: "linear", min: 0, max: 1 },
          y: { kind: "linear", min: 0, max: 1 },
          padding: { t: 0, r: 0, b: 0, l: 0 },
        },
      },
      children: [
        ...(reference === null
          ? []
          : [
              kit.part(
                "reference-line",
                { name: "Reference", orientation: "horizontal" },
                { plot: { y: up(reference) } },
              ),
            ]),
        kit.part("line", { name: "Track", points: track, emphasis }),
        ...(latest === undefined || size === "word"
          ? []
          : [
              kit.part(
                "milestone",
                { name: "Latest", emphasis: emphasis === "muted" ? "muted" : "emphasised" },
                { plot: { x: latest[0], y: up(latest[1]) } },
              ),
            ]),
      ],
    }
  },
})
