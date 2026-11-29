import type { Layer } from "../layers.js"
import { numbered, spanOf } from "./marks.js"

const percent = 100

const columnsOf = (layers: readonly Layer[]) =>
  numbered(layers, "Column")
    .map(({ box }) => box)
    .toSorted((a, b) => a.x - b.x)

export const column = {
  "column-fill": (layers: readonly Layer[]) => {
    const columns = columnsOf(layers)
    return columns.slice(1).map((next, i) => (columns[i]!.w / (next.x - columns[i]!.x)) * percent)
  },
  "column-aspect": (layers: readonly Layer[]) => {
    const columns = columnsOf(layers)
    if (columns.length === 0) return []
    const run = spanOf(columns, "x", "w")
    return [(run.to - run.from) / Math.max(...columns.map(({ h }) => h))]
  },
}
