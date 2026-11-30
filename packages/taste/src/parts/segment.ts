import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const shades = ["darkest", "dark", "light", "lightest"] as const

export const segment = definePart({
  name: "segment",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Segment"),
    emphasis,
    shade: choice(shades, "darkest"),
    on: choice(["zero", "segment"], "zero"),
    orientation: choice(["vertical", "horizontal"], "vertical"),
  },
  variants: emphases,
  settings: {
    lit: "accent1",
    rest: "text",
    shades: {
      darkest: "{part.segment.shade.darkest}",
      dark: "{part.segment.shade.dark}",
      light: "{part.segment.shade.light}",
      lightest: "{part.segment.shade.lightest}",
    },
    gap: { weight: "{part.segment.gap}", color: "background" },
  },
  build: ({ name, emphasis, shade, on, orientation }, { lit, rest, shades, gap }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      sizing: orientation === "vertical" ? { w: "fill", h: "fixed" } : { w: "fixed", h: "fill" },
      radius: 0,
      fills: [{ kind: "solid", color: { var: emphasis === "emphasised" ? lit : rest } }],
      ...(emphasis === "emphasised" ? {} : { opacity: shades[shade] }),
      ...(on === "segment"
        ? {
            strokes: [{ kind: "solid", color: { var: gap.color } }],
            stroke: {
              weight: gap.weight,
              align: "inside",
              dash: "solid",
              sides: orientation === "vertical" ? { b: gap.weight } : { l: gap.weight },
            },
          }
        : {}),
    },
  }),
})
