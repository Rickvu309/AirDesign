import settings from "../../files/variables/by-part/range-bar.json" with { type: "json" }
import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const rangeBar = definePart({
  name: "range-bar",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Bar"),
    edges: choice(["inset", "flush"], "inset"),
    fill: choice(["tint", "solid"], "tint"),
    end: choice(["firm", "open"], "firm"),
    emphasis,
  },
  variants: emphases,
  settings: {
    gap: "{part.range-bar.gap}",
    radius: "{part.range-bar.radius}",
    tints: {
      default: { color: "accent1", opacity: "{part.range-bar.tint}" },
      emphasised: { color: "accent1", opacity: "{part.range-bar.tint.emphasised}" },
      muted: { color: "text", opacity: "{part.range-bar.tint.muted}" },
    },
    behind: "background",
    fade: settings["part.range-bar.fade.start"],
  },
  build: ({ name, end, edges, fill, emphasis }, { gap, radius, tints, behind, fade }) => ({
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
      {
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
      },
    ],
  }),
})
