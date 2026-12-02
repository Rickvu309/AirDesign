import { choice, emphasis, emphases, text } from "../block-props.js"
import { markPart } from "../block-tree.js"
import { definePart } from "./define-part.js"

export const rangeBar = definePart({
  name: "range-bar",
  group: "mark",
  tier: "compound",
  props: {
    name: text("Bar"),
    mark: choice(["bar", "box"], "bar"),
    edges: choice(["inset", "flush"], "inset"),
    fill: choice(["tint", "solid"], "tint"),
    candle: choice(["none", "rising", "falling", "flat"], "none"),
    end: choice(["firm", "open"], "firm"),
    emphasis,
  },
  variants: emphases,
  settings: {
    candle: {
      color: "accent1",
      weight: "{part.range-bar.candle.weight}",
      flatWeight: "{part.range-bar.candle.flatWeight}",
    },
    gap: "{part.range-bar.gap}",
    radius: "{part.range-bar.radius}",
    tints: {
      default: { color: "accent1", opacity: "{part.range-bar.tint}" },
      emphasised: { color: "accent1", opacity: "{part.range-bar.tint.emphasised}" },
      muted: { color: "text", opacity: "{part.range-bar.tint.muted}" },
    },
    behind: "background",
    fade: "{part.range-bar.fade.start}",
  },
  build: (
    { name, mark, end, edges, fill, candle, emphasis },
    { gap, radius, tints, behind, fade, candle: look },
    kit,
  ) => {
    if (mark === "box") return kit.part("bar", { name, emphasis })
    if (candle !== "none") {
      const lit = { kind: "solid" as const, color: { var: look.color } }
      return markPart({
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
      })
    }
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "fill" },
        layout: {
          mode: "row",
          gap: 0,
          padding: { t: gap, r: edges === "flush" ? 0 : gap, b: gap, l: 0 },
          align: "top-left",
        },
      },
      children: [
        markPart({
          type: "shape",
          name: "Fill",
          props: {
            geometry: { kind: "rect" },
            sizing: { w: "fill", h: "fill" },
            radius,
            fills: [
              end === "firm"
                ? {
                    kind: "solid",
                    color: { var: tints[emphasis].color },
                    ...(fill === "tint" ? { opacity: tints[emphasis].opacity } : {}),
                  }
                : {
                    kind: "gradient",
                    shape: "linear",
                    angle: 0,
                    stops: [
                      { at: 0, color: { var: tints[emphasis].color } },
                      { at: fade, color: { var: tints[emphasis].color } },
                      { at: 1, color: { var: behind } },
                    ],
                    ...(fill === "tint" ? { opacity: tints[emphasis].opacity } : {}),
                  },
            ],
          },
        }),
      ],
    }
  },
})
