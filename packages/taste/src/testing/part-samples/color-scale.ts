import type { Kit } from "../../parts/define-part.js"
import type { PartSample } from "./sample.js"

const columns = [0, 1, 2]
const width = 448

const cases = [
  { low: "Low", high: "High" },
  { emphasis: "emphasised", ramp: "diverging", low: "Below target", middle: "Target", high: "Above target" },
  { emphasis: "muted", low: "Low", high: "High" },
  {
    hard: "Long text",
    ramp: "diverging",
    low: "Below the annual operating target",
    middle: "Target",
    high: "Above the annual operating target",
  },
  { hard: "Empty text", low: "", high: "" },
  { hard: "Number text", low: "0", middle: "1,250", high: "2,500" },
]

export function colorScaleSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ hard, ...props }) =>
    columns.map((column) => ({
      hard,
      props,
      column,
      empty: hard === "Empty text",
      node: kit.part("color-scale", props, {
        box: { x: 0, y: 0, w: width, h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
      }),
    })),
  )
}
