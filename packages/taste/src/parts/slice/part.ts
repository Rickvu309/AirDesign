import { choice, emphasis, emphases, fraction, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { shades } from "../shades.js"
import { turns, wedge } from "../wedge.js"

export const numberedSliceSeries = ["1", "4", "5", "7", "8", "10"] as const

export const slice = definePart({
  name: "slice",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Slice"),
    from: fraction(0),
    to: fraction(1),
    hole: fraction(0),
    turn: choice(turns, "full"),
    emphasis,
    shade: choice(shades, "darkest"),
    series: choice(["none", ...numberedSliceSeries], "none"),
  },
  variants: emphases,
  settings: {
    lit: "accent1",
    seriesColors: {
      "1": "{part.slice.series.1}",
      "4": "{part.slice.series.4}",
      "5": "{part.slice.series.5}",
      "7": "{part.slice.series.7}",
      "8": "{part.slice.series.8}",
      "10": "{part.slice.series.10}",
    },
    rest: "text",
    shades: {
      darkest: "{part.slice.shade.darkest}",
      dark: "{part.slice.shade.dark}",
      light: "{part.slice.shade.light}",
      lightest: "{part.slice.shade.lightest}",
    },
    gap: { weight: "{part.slice.gap}", color: "background" },
  },
  build: ({ name, from, to, hole, turn, emphasis, shade, series }, { lit, rest, shades, gap, seriesColors }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d: wedge(from, to, hole, turn) },
      fills: [
        series !== "none"
          ? { kind: "solid", color: seriesColors[series] }
          : emphasis === "emphasised"
            ? { kind: "solid", color: { var: lit } }
            : {
                kind: "solid",
                color: { var: rest },
                opacity: shades[emphasis === "muted" && shade !== "lightest" ? "light" : shade],
              },
      ],
      strokes: [{ kind: "solid", color: { var: gap.color } }],
      stroke: { weight: gap.weight, align: "center", dash: "solid" },
    },
  }),
})
