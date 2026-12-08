import { isText, type Layer } from "../../../../testing/layers.js"
import { spanOf } from "../../../../testing/measures/marks.js"

export const confusionMatrix = {
  "confusion-matrix-grid-aspect": (layers: readonly Layer[]) => {
    const boxes = layers.filter(({ name }) => name.startsWith("Tile: ")).map(({ box }) => box)
    if (boxes.length === 0) return []
    const x = spanOf(boxes, "x", "w")
    const y = spanOf(boxes, "y", "h")
    return [((x.to - x.from) / (y.to - y.from)) * 100]
  },
  "confusion-matrix-printed-counts": (layers: readonly Layer[]) => {
    const counts = layers.filter(({ name }) => name.startsWith("Count: "))
    return counts.length === 0
      ? []
      : [
          (counts.filter(isText).filter(({ chars }) => /^\d{1,3}(?:,\d{3})*$/u.test(chars)).length / counts.length) *
            100,
        ]
  },
}
