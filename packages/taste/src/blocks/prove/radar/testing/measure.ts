import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf, spanOf } from "../../../../testing/measures/marks.js"

export const radar = {
  "radar-geometry": (layers: readonly Layer[]) => {
    const [outer] = itemsOf(layers, "Grid").slice(-1)
    const labels = itemsOf(layers, "Criterion").filter(isText)
    if (outer === undefined || labels.length === 0) return []
    const x = Array.from(outer.path?.matchAll(/[ML]([^\s]+) /gu) ?? [], (match) => Number(match[1]))
    const w = Math.max(...x) - Math.min(...x)
    const polygon = { ...outer.box, x: outer.box.x + Math.min(...x), w }
    const { from, to } = spanOf([polygon, ...labels.map(({ box }) => box)], "x", "w")
    return [(100 * w) / (to - from)]
  },
}
