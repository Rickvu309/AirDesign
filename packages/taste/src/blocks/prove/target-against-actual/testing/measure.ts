import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

const percent = 100

export const targetAgainstActual = {
  "target-bar-fill": (layers: readonly Layer[]) => {
    const bars = itemsOf(layers, "Bar").map(({ box }) => box)
    const centres = bars.map(({ y, h }) => y + h / 2).toSorted((a, b) => a - b)
    const pitches = centres.slice(1).map((centre, i) => centre - centres[i]!)
    return bars.length < 2 ? [] : [(median(bars.map(({ h }) => h)) / median(pitches)) * percent]
  },
}
