import { choice, emphasis, emphases, text } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"

export const states = ["positive", "caution", "negative", "neutral"] as const
export const markSizes = ["regular", "large"] as const

type Named = `{${string}}`

const stroke = (name: string, w: Named, h: Named, ink: Named, round = false): TemplateNode => ({
  type: "shape",
  name,
  props: {
    geometry: round ? { kind: "ellipse" } : { kind: "rect" },
    box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: "fixed" },
    fills: [{ kind: "solid", color: ink }],
  },
})

export const statusMark = definePart({
  name: "status-mark",
  group: "mark",
  tier: "simple",
  props: { name: text("Mark"), state: choice(states, "neutral"), size: choice(markSizes, "regular"), emphasis },
  variants: emphases,
  settings: {
    sizes: { regular: "{part.status-mark.size}", large: "{part.status-mark.size.large}" },
    length: "{part.status-mark.length}",
    weight: "{part.status-mark.weight}",
    arm: "{part.status-mark.arm}",
    tall: "{part.status-mark.tall}",
    gap: "{part.status-mark.gap}",
    radius: "{part.status-mark.radius}",
    ink: "{part.status-mark.glyph}",
    fills: {
      positive: "{part.status-mark.positive}",
      caution: "{part.status-mark.caution}",
      negative: "{part.status-mark.negative}",
      neutral: "{part.status-mark.neutral}",
    },
    faded: "{part.status-mark.faded}",
  },
  build: ({ name, state, size, emphasis }, { sizes, length, weight, arm, tall, gap, radius, ink, fills, faded }) => {
    const glyphs = {
      positive: [
        stroke("Top", weight, arm, ink),
        stroke("Across", length, weight, ink),
        stroke("Foot", weight, arm, ink),
      ],
      caution: [stroke("Stem", weight, tall, ink), stroke("Dot", weight, weight, ink, true)],
      negative: [stroke("Across", length, weight, ink)],
      neutral: [stroke("Upper", length, weight, ink), stroke("Lower", length, weight, ink)],
    }
    return {
      type: "frame",
      name,
      props: {
        box: { x: 0, y: 0, w: sizes[size], h: sizes[size], rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        radius,
        fills: [{ kind: "solid", color: fills[state], ...(emphasis === "muted" ? { opacity: faded } : {}) }],
        layout: {
          mode: "column",
          gap: state === "positive" ? 0 : gap,
          padding: { t: 0, r: 0, b: 0, l: 0 },
          align: "center-center",
        },
      },
      children: glyphs[state],
    }
  },
})
