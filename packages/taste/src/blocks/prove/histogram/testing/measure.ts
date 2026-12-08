import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

const percent = 100

export const histogram = {
  "histogram-gap": (layers: readonly Layer[]) => {
    const columns = itemsOf(layers, "Column")
      .map(({ box }) => box)
      .toSorted((a, b) => a.x - b.x)
    if (columns.length < 2) return []
    const gaps = columns.slice(1).map((next, i) => next.x - (columns[i]!.x + columns[i]!.w))
    return [(median(gaps) / median(columns.map(({ w }) => w))) * percent]
  },
  "histogram-bins": (layers: readonly Layer[]) => [itemsOf(layers, "Value").length],
}
