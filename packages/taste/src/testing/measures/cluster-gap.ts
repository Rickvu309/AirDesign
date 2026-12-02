import type { Layer } from "../layers.js"
import { itemsOf, spanOf } from "./marks.js"
import { categoryMarks, seriesMarks } from "./series-marks.js"

export function narrowClusterGaps(layers: readonly Layer[], orientation: "horizontal" | "vertical"): number[] {
  const position = orientation === "horizontal" ? "y" : "x"
  const width = orientation === "horizontal" ? "h" : "w"
  const byCluster = categoryMarks(seriesMarks(layers), itemsOf(layers, "Name"))
  const clusters = [...byCluster.values()]
    .map((boxes) => ({ ...spanOf(boxes, position, width), widest: Math.max(...boxes.map((box) => box[width])) }))
    .toSorted((a, b) => a.from - b.from)
  const tooNarrow = clusters.slice(1).filter((next, at) => {
    const previous = clusters[at]!
    return next.from - previous.to <= Math.max(previous.widest, next.widest)
  })
  return clusters.length < 2 ? [] : [tooNarrow.length]
}
