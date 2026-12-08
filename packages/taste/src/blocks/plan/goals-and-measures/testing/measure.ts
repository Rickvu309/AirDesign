import type { Layer } from "../../../../testing/layers.js"
import { headerCells } from "../../../../testing/measures/marks.js"

const values = ["Baseline", "Progress to target"]

export const goalsAndMeasures = {
  "goals-and-measures-name-share": (layers: readonly Layer[]) => {
    const cells = headerCells(layers)
    const first = cells.find(({ name }) => values.includes(name))
    if (first === undefined || cells.length === 0) return []
    const left = Math.min(...cells.map(({ box }) => box.x))
    const right = Math.max(...cells.map(({ box }) => box.x + box.w))
    return [((first.box.x - left) / (right - left)) * 100]
  },
}
