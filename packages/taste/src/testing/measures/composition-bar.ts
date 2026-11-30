import { isText, type Layer } from "../layers.js"
import { numbered, spanOf } from "./marks.js"

const percent = 100
const slideWidth = 1920

export const compositionBar = {
  "comp-thickness": (layers: readonly Layer[]) => {
    const segments = numbered(layers, "Segment")
    const values = numbered(layers, "Value").filter(isText)
    return values.length === 0 ? [] : segments.map(({ box }) => box.h / values[0]!.fontSize)
  },
  "comp-length": (layers: readonly Layer[]) => {
    const segments = numbered(layers, "Segment").map(({ box }) => box)
    if (segments.length === 0) return []
    const { from, to } = spanOf(segments, "x", "w")
    return [((to - from) / slideWidth) * percent]
  },
}
