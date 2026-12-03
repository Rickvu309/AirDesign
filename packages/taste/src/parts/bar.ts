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
    treatment: choice(["solid", "range", "candle"], "solid"),
    fill: choice(["tint", "solid"], "tint"),
    candle: choice(["rising", "falling", "flat"], "rising"),
    end: choice(["firm", "open"], "firm"),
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
    candle: {
      color: "accent1",
      weight: "{part.bar.candle.weight}",
      flatWeight: "{part.bar.candle.flatWeight}",
    },
    range: {
      radius: "{part.bar.range.radius}",
      tints: {
        default: { color: "accent1", opacity: "{part.bar.range.tint}" },
        emphasised: { color: "accent1", opacity: "{part.bar.range.tint.emphasised}" },
        muted: { color: "text", opacity: "{part.bar.range.tint.muted}" },
      },
      behind: "background",
      fade: "{part.bar.range.fade.start}",
    },
    muted: { color: "text", opacity: "{part.bar.faded}" },
  },
  build: (
    { name, emphasis, orientation, tone, treatment, fill, candle, end },
    { tones, muted, range, candle: look },
  ) => {
    if (treatment === "candle") {
      const lit = { kind: "solid" as const, color: { var: look.color } }
      return {
        type: "shape",
        name,
        props: {
          geometry: { kind: "rect" },
          fills: candle === "rising" ? [] : [lit],
          radius: 0,
          sizing: { w: "fill", h: candle === "flat" ? "fixed" : "fill" },
          ...(candle === "rising"
            ? { strokes: [lit], stroke: { weight: look.weight, align: "inside", dash: "solid" } }
            : {}),
          ...(candle === "flat"
            ? { box: { x: 0, y: 0, w: look.flatWeight, h: look.flatWeight, rotation: 0, flipH: false, flipV: false } }
            : {}),
        },
      }
    }
    if (treatment === "range") {
      const { color, opacity } = range.tints[emphasis]
      const tint = fill === "tint" ? { opacity } : {}
      return {
        type: "shape",
        name,
        props: {
          geometry: { kind: "rect" },
          sizing: { w: "fill", h: "fill" },
          radius: range.radius,
          fills: [
            end === "firm"
              ? { kind: "solid", color: { var: color }, ...tint }
              : {
                  kind: "gradient",
                  shape: "linear",
                  angle: 0,
                  stops: [
                    { at: 0, color: { var: color } },
                    { at: range.fade, color: { var: color } },
                    { at: 1, color: { var: range.behind } },
                  ],
                  ...tint,
                },
          ],
        },
      }
    }
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        sizing: orientation === "horizontal" ? { w: "fixed", h: "fill" } : { w: "fill", h: "fixed" },
        radius: 0,
        fills: [{ kind: "solid", color: { var: emphasis === "muted" ? muted.color : tones[tone] } }],
        ...(emphasis === "muted" ? { opacity: muted.opacity } : {}),
      },
    }
  },
})
