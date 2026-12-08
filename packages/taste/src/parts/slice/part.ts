import { choice, emphasis, emphases, fraction, text } from "../../block-props.js"
import { fixedFacts } from "../../fixed-facts.js"
import { definePart } from "../define-part.js"
import { shades } from "../segment/part.js"

const rules = { precision: fixedFacts.pathRoundingScale, halfStart: fixedFacts.halfArcStartTurn }
export const numberedSliceSeries = ["1", "4", "5", "7", "8", "10"] as const

const half = 1 / 2
const turn = Math.PI * 2

export const turns = ["full", "half"] as const
export type Turn = (typeof turns)[number]

const circles = {
  full: { start: 0, sweep: 1, rx: half, ry: half, cy: half },
  half: { start: rules.halfStart, sweep: half, rx: half, ry: 1, cy: 1 },
} as const

const fixed = (value: number) => String(Math.round(value * rules.precision) / rules.precision)

export function pointOn(on: Turn, share: number, ring: number): string {
  const { start, sweep, rx, ry, cy } = circles[on]
  const angle = (start + share * sweep) * turn
  const across = rx * ring
  const down = ry * ring
  return `${fixed(half + across * Math.sin(angle))} ${fixed(cy - down * Math.cos(angle))}`
}

export function wedge(from: number, to: number, hole: number, on: Turn = "full"): string {
  const { sweep, rx, ry, cy } = circles[on]
  const large = (to - from) * sweep > half ? 1 : 0
  const arc = (ring: number, clockwise: 0 | 1, share: number, long = large) =>
    `A${fixed(rx * ring)} ${fixed(ry * ring)} 0 ${String(long)} ${String(clockwise)} ${pointOn(on, share, ring)}`
  if (on === "full" && from === 0 && to === 1) {
    const loop = (ring: number, clockwise: 0 | 1) =>
      `M${pointOn(on, 0, ring)} ${arc(ring, clockwise, half, 0)} ${arc(ring, clockwise, 1, 0)} Z`
    return hole === 0 ? loop(1, 1) : `${loop(1, 1)} ${loop(hole, 0)}`
  }
  if (hole === 0) return `M${fixed(half)} ${fixed(cy)} L${pointOn(on, from, 1)} ${arc(1, 1, to)} Z`
  return `M${pointOn(on, from, 1)} ${arc(1, 1, to)} L${pointOn(on, to, hole)} ${arc(hole, 0, from)} Z`
}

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
