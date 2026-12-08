import type { Layer } from "../../../../testing/layers.js"
import { narrowClusterGaps } from "../../../../testing/measures/cluster-gap.js"
import { itemsOf, spanOf } from "../../../../testing/measures/marks.js"
import { categoryBoxes, seriesMarks } from "../../../../testing/measures/series-marks.js"

const percent = 100

const columnsOf = (layers: readonly Layer[]) => {
  const segments = seriesMarks(layers)
  const columns =
    segments.length === 0
      ? itemsOf(layers, "Column").map(({ box }) => box)
      : [...categoryBoxes(segments, itemsOf(layers, "Name")).values()]
  return columns.toSorted((a, b) => a.x - b.x)
}

export const column = {
  "column-cluster-gap": (layers: readonly Layer[]) => narrowClusterGaps(layers, "vertical"),
  "column-fill": (layers: readonly Layer[]) => {
    const columns = columnsOf(layers)
    return columns.slice(1).map((next, i) => (columns[i]!.w / (next.x - columns[i]!.x)) * percent)
  },
  "column-aspect": (layers: readonly Layer[]) => {
    const columns = columnsOf(layers)
    if (columns.length === 0) return []
    const run = spanOf(columns, "x", "w")
    return [
      (run.to - run.from) / Math.max(...[...itemsOf(layers, "Column"), ...seriesMarks(layers)].map(({ box }) => box.h)),
    ]
  },
}
