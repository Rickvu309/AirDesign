import { blockRules, choice, emphasis, emphases, fraction, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { shades } from "./segment.js"

const rules = blockRules({ precision: 10_000 })
const half = 1 / 2
const turn = Math.PI * 2

const fixed = (value: number) => String(Math.round(value * rules.precision) / rules.precision)

function pointAt(share: number, radius: number): string {
  const angle = share * turn
  return `${fixed(half + radius * Math.sin(angle))} ${fixed(half - radius * Math.cos(angle))}`
}

export function wedge(from: number, to: number, hole: number): string {
  const large = to - from > half ? 1 : 0
  const outer = half
  const inner = half * hole
  const rim = `A${fixed(outer)} ${fixed(outer)} 0 ${String(large)} 1 ${pointAt(to, outer)}`
  if (inner === 0) return `M${fixed(half)} ${fixed(half)} L${pointAt(from, outer)} ${rim} Z`
  const back = `A${fixed(inner)} ${fixed(inner)} 0 ${String(large)} 0 ${pointAt(from, inner)}`
  return `M${pointAt(from, outer)} ${rim} L${pointAt(to, inner)} ${back} Z`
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
    emphasis,
    shade: choice(shades, "darkest"),
  },
  variants: emphases,
  settings: {
    lit: "accent1",
    rest: "text",
    shades: {
      darkest: "{part.slice.shade.darkest}",
      dark: "{part.slice.shade.dark}",
      light: "{part.slice.shade.light}",
      lightest: "{part.slice.shade.lightest}",
    },
    gap: { weight: "{part.slice.gap}", color: "background" },
  },
  build: ({ name, from, to, hole, emphasis, shade }, { lit, rest, shades, gap }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d: wedge(from, to, hole) },
      fills: [
        emphasis === "emphasised"
          ? { kind: "solid", color: { var: lit } }
          : { kind: "solid", color: { var: rest }, opacity: shades[shade] },
      ],
      strokes: [{ kind: "solid", color: { var: gap.color } }],
      stroke: { weight: gap.weight, align: "center", dash: "solid" },
    },
  }),
})
