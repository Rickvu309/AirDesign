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
    fade: "{part.range-bar.fade.start}",
  },
  build: ({ name, mark, end, edges, fill, emphasis }, { gap, radius, tints, behind, fade }, kit) => {
    if (mark === "box") return kit.part("bar", { name, emphasis })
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
