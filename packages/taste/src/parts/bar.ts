import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const orientation = choice(["horizontal", "vertical"], "horizontal")

export const bar = definePart({
  name: "bar",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Bar"),
    emphasis,
    orientation,
    tone: choice(["accent", "pair", "positive", "negative", "total", "remainder"], "accent"),
  },
  variants: emphases,
  settings: {
    tones: {
      accent: "accent1",
      pair: "accent2",
      positive: "positive",
      negative: "negative",
      total: "total",
      remainder: "background2",
    },
    muted: { color: "text", opacity: "{part.bar.faded}" },
  },
  build: ({ name, emphasis, orientation, tone }, { tones, muted }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      sizing: orientation === "horizontal" ? { w: "fixed", h: "fill" } : { w: "fill", h: "fixed" },
      radius: 0,
      fills: [{ kind: "solid", color: { var: emphasis === "muted" ? muted.color : tones[tone] } }],
      ...(emphasis === "muted" ? { opacity: muted.opacity } : {}),
    },
  }),
})
