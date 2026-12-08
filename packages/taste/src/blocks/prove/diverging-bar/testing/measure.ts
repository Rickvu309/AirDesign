import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

const percent = 100

export const divergingBar = {
  "diverging-bar-fill": (layers: readonly Layer[]) => {
    const segments = itemsOf(layers, "Segment").map(({ box }) => box)
    const centres = [...new Set(segments.map(({ y, h }) => y + h / 2))].toSorted((a, b) => a - b)
    const pitches = centres.slice(1).map((centre, i) => centre - centres[i]!)
    return pitches.length === 0 ? [] : [(median(segments.map(({ h }) => h)) / median(pitches)) * percent]
  },
  "diverging-labelled-share": (layers: readonly Layer[]) => {
    const segments = itemsOf(layers, "Segment").length
    return segments === 0 ? [] : [(itemsOf(layers, "Value").length / segments) * percent]
  },
}
