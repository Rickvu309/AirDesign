import type { Emphasis } from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { isStrong, type RampFill } from "../ramps.js"
import { none } from "./table.js"

export function heatReading(
  kit: Kit,
  name: string,
  text: string,
  fill: RampFill | "missing",
  emphasis: Emphasis = "default",
): LayoutFrame {
  return {
    type: "frame",
    name: `Heat: ${name}`,
    props: {
      sizing: { w: "fill", h: "fill" },
      layout: { mode: "grid", columns: [{ fr: 1 }], rows: [{ fr: 1 }], gap: 0, padding: none },
    },
    children: [
      kit.part("heat-cell", { name: "Fill", fill, missing: "blank", emphasis }, { cell: { row: 0, col: 0 } }),
      kit.part(
        "value-label",
        {
          name,
          text,
          treatment: "heat",
          align: "center",
          figures: "tabular",
          weight: emphasis === "emphasised" ? "bold" : "regular",
          emphasis: fill === "missing" ? "muted" : "default",
          on: fill !== "missing" && isStrong(fill) ? "accent" : "page",
        },
        { cell: { row: 0, col: 0 }, sizing: { w: "fill", h: "fill" } },
      ),
    ],
  }
}
