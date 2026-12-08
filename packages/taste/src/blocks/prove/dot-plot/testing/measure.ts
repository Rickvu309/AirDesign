import type { Layer } from "../../../../testing/layers.js"
import { median, itemsOf } from "../../../../testing/measures/marks.js"

const percent = 100

const dotsOf = (layers: readonly Layer[]) => [...itemsOf(layers, "First"), ...itemsOf(layers, "Second")]

export const dotPlot = {
  "dot-size": (layers: readonly Layer[]) => {
    const dots = dotsOf(layers)
    return dots.length === 0 ? [] : [median(dots.map(({ box }) => box.w))]
  },
  "dot-row-fill": (layers: readonly Layer[]) => {
    const rows = itemsOf(layers, "Row")
      .map(({ box }) => box.y + box.h / 2)
      .toSorted((a, b) => a - b)
    const pitches = rows.slice(1).map((centre, at) => centre - rows[at]!)
    const dots = dotsOf(layers)
    return pitches.length === 0 || dots.length === 0
      ? []
      : [(median(dots.map(({ box }) => box.w)) / median(pitches)) * percent]
  },
}
