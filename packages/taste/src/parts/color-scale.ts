import { choice, emphasis, emphases, text } from "../block-props.js"
import { rampFill, ramps, rampSteps } from "../ramps.js"
import { definePart } from "./define-part.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export const colorScale = definePart({
  name: "color-scale",
  group: "scale",
  tier: "compound",
  props: {
    name: text("Scale"),
    ramp: choice(ramps, "sequential"),
    low: text("Low", "the words under the first step"),
    middle: text("", "the words under the middle step, such as the midpoint of a diverging ramp, or empty for none"),
    high: text("High", "the words under the last step"),
    emphasis,
  },
  variants: emphases,
  settings: {
    steps: {
      x: 0,
      y: 0,
      w: "{part.color-scale.width}",
      h: "{part.color-scale.height}",
      rotation: 0,
      flipH: false,
      flipV: false,
    },
    gap: "{part.color-scale.gap}",
    near: "{part.color-scale.near}",
  },
  build: ({ name, ramp, low, middle, high, emphasis }, { steps, gap, near }, kit) => {
    const ends = [
      { at: "low", words: low, align: "left" },
      ...(middle.trim() === "" ? [] : [{ at: "middle", words: middle, align: "center" }]),
      { at: "high", words: high, align: "right" },
    ] as const
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: { mode: "column", gap: near, padding: flat, align: "top-left" },
      },
      children: [
        {
          type: "frame",
          name: `${name} steps`,
          props: {
            box: steps,
            sizing: { w: "fixed", h: "fixed" },
            layout: { mode: "row", gap, padding: flat, align: "center-left" },
          },
          children: rampSteps.map((n) =>
            kit.part("heat-cell", { name: `${name} step ${String(n)}`, fill: rampFill(ramp, n), emphasis }),
          ),
        },
        {
          type: "frame",
          name: `${name} ends`,
          props: {
            box: { ...steps, h: 0 },
            sizing: { w: "fixed", h: "hug" },
            layout: {
              mode: "grid",
              columns: ends.map(({ at }) => (at === "middle" ? "hug" : { fr: 1 })),
              rows: ["hug"],
              gap: 0,
              padding: flat,
            },
          },
          children: ends.map(({ at, words, align }) =>
            kit.part("label", {
              name: `${name} ${at}`,
              text: words,
              size: "caption",
              align,
              emphasis: emphasis === "muted" ? "muted" : "default",
            }),
          ),
        },
      ],
    }
  },
})
