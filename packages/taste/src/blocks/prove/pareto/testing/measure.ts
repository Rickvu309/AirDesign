import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

export const pareto = {
  "pareto-geometry": (layers: readonly Layer[]) => {
    const columns = itemsOf(layers, "Bar")
      .map(({ box }) => box)
      .toSorted((a, b) => a.x - b.x)
    const labels = itemsOf(layers, "Cause")
      .map(({ box }) => box)
      .toSorted((a, b) => a.x - b.x)
    const pitches = labels.slice(1).map((box, i) => box.x + box.w / 2 - labels[i]!.x - labels[i]!.w / 2)
    if (columns.length === 0 || pitches.length === 0) return []
    return [(median(columns.map(({ w }) => w)) / median(pitches)) * 100]
  },
}
