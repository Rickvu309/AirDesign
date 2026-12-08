import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, spanOf } from "../../../../testing/measures/marks.js"

const judged = 1080

export const line = {
  "line-stroke": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const weights = itemsOf(layers, "Series").flatMap(({ stroke }) => (stroke === undefined ? [] : [stroke]))
    return weights.length === 0 ? [] : [(Math.max(...weights) * judged) / slide.h]
  },
  "line-aspect": (layers: readonly Layer[]) => {
    const boxes = itemsOf(layers, "Series").map(({ box }) => box)
    if (boxes.length === 0) return []
    const across = spanOf(boxes, "x", "w")
    const down = spanOf(boxes, "y", "h")
    return [(across.to - across.from) / (down.to - down.from)]
  },
}
