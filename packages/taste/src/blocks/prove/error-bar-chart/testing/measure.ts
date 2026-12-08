import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

const percent = 100

export const errorBarChart = {
  "error-bar-chart-geometry": (layers: readonly Layer[]) => {
    const baseline = layers.find(({ name }) => name === "Baseline")
    const top = Math.min(...itemsOf(layers, "Gridline").map(({ box }) => box.y + box.h / 2))
    const intervals = itemsOf(layers, "Interval")
    if (baseline === undefined || intervals.length === 0 || !Number.isFinite(top)) return []
    const span = baseline.box.y + baseline.box.h / 2 - top
    return [(median(intervals.map(({ box }) => box.h)) / span) * percent]
  },
}
