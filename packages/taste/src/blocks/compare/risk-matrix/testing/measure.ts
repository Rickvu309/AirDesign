import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, spanOf } from "../../../../testing/measures/marks.js"

export const riskMatrix = {
  "risk-matrix-exhibit-proportion": (layers: readonly Layer[]) => {
    const matrix = layers.find(({ name }) => name === "Matrix")
    return matrix === undefined || matrix.box.h === 0 ? [] : [matrix.box.w / matrix.box.h]
  },
  "risk-matrix-band-count": (layers: readonly Layer[]) => [
    itemsOf(layers, "Likelihood").length,
    itemsOf(layers, "Impact").length,
  ],
  "risk-matrix-cell-height-share": (layers: readonly Layer[]) => {
    const matrix = layers.find(({ name }) => name === "Matrix")
    const cells = itemsOf(layers, "Cell")
    if (matrix === undefined || matrix.box.h === 0 || cells.length === 0) return []
    const { from, to } = spanOf(
      cells.map(({ box }) => box),
      "y",
      "h",
    )
    return [(to - from) / matrix.box.h]
  },
}
