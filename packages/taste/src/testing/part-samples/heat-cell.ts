import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

export function heatCellSpecimens(kit: Kit): readonly PartSample[] {
  const rates = [
    { value: "16%", fill: "sequential 1" },
    { value: "48%", fill: "sequential 3" },
    { value: "84%", fill: "sequential 5" },
  ]
  const cases: readonly (Case & { readonly cells: readonly Readonly<Record<string, string>>[] })[] = [
    { emphasis: "default", cells: rates },
    { emphasis: "emphasised", cells: [rates[0]!, { ...rates[1]!, emphasis: "emphasised" }, rates[2]!] },
    { emphasis: "muted", cells: rates.map((cell) => ({ ...cell, emphasis: "muted" })) },
    { hard: "Long text", cells: [{ value: "Supplier shortfall and freight delay", fill: "sequential 3" }] },
    { hard: "Empty text", cells: [{ fill: "empty" }, { fill: "missing" }, { fill: "sequential 3" }] },
    { hard: "Number text", cells: [{ value: "1,248.75", fill: "sequential 5" }] },
  ]
  const rooms = [
    { w: 96, h: 48, longW: 250, longH: 76, numberW: 156, size: "regular" },
    { w: 120, h: 60, longW: 288, longH: 84, numberW: 184, size: "regular" },
    { w: 148, h: 76, longW: 392, longH: 112, numberW: 248, size: "large" },
  ]
  const origin = { x: 0, y: 0, rotation: 0, flipH: false, flipV: false }
  const fixed = { w: "fixed", h: "fixed" } as const
  const gap = 6
  return cases.flatMap(({ hard, emphasis = "default", cells }) =>
    rooms.map(({ w, h, longW, longH, numberW, size }, column) => {
      const long = hard === "Long text"
      const cellWidth = long ? longW : hard === "Number text" ? numberW : w
      const cellHeight = long ? longH : h
      return {
        hard,
        props: { emphasis, size },
        column,
        empty: hard === "Empty text",
        node: {
          type: "frame" as const,
          name: "Heat cell examples",
          props: {
            box: { ...origin, w: cells.length * cellWidth + (cells.length - 1) * gap, h: cellHeight },
            sizing: fixed,
            layout: { mode: "row" as const, gap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" as const },
          },
          children: cells.map((cell, index) =>
            kit.part(
              "heat-cell",
              { name: `Heat cell ${index + 1}`, size, ...cell },
              {
                box: { ...origin, w: cellWidth, h: cellHeight },
                sizing: fixed,
              },
            ),
          ),
        },
      }
    }),
  )
}
