import type { Layer } from "../../../../testing/layers.js"
import { median, itemsOf } from "../../../../testing/measures/marks.js"

const percent = 100

export const waterfall = {
  "wf-fill": (layers: readonly Layer[]) => {
    const bars = itemsOf(layers, "Bar")
      .map(({ box }) => box)
      .toSorted((a, b) => a.x - b.x)
    const pitches = bars.slice(1).map((next, i) => next.x - bars[i]!.x)
    return bars.length < 2 ? [] : [(median(bars.map(({ w }) => w)) / median(pitches)) * percent]
  },
  "wf-bars": (layers: readonly Layer[]) => [itemsOf(layers, "Bar").length],
}
