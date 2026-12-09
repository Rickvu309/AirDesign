import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { fillSettings, rampFills } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { shades } from "../shades.js"

export const segment = definePart({
  name: "segment",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Segment"),
    emphasis,
    shade: choice(shades, "darkest"),
    ramp: choice(["none", ...rampFills], "none"),
    fill: choice(["solid", "outline"], "solid"),
    on: choice(["zero", "segment"], "zero"),
    orientation: choice(["vertical", "horizontal"], "vertical"),
    tint: choice(["full", "light"], "full"),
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
    tinted: "{part.segment.tint}",
    ramps: fillSettings("segment"),
  },
  build: ({ name, emphasis, shade, ramp, fill, on, orientation, tint }, { lit, rest, shades, gap, ramps, tinted }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      sizing: orientation === "vertical" ? { w: "fill", h: "fixed" } : { w: "fixed", h: "fill" },
      radius: 0,
      ...(fill === "outline"
        ? {
            fills: [],
            strokes: [{ kind: "solid", color: { var: rest } }],
            stroke: { weight: gap.weight, align: "inside", dash: "solid" },
          }
        : ramp !== "none"
          ? { fills: [{ kind: "solid", color: ramps[ramp] }] }
          : {
              fills: [{ kind: "solid", color: { var: emphasis === "emphasised" ? lit : rest } }],
              ...(emphasis === "emphasised"
                ? tint === "light"
                  ? { opacity: tinted }
                  : {}
                : { opacity: shades[shade] }),
            }),
      ...(fill === "solid" && on === "segment"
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
