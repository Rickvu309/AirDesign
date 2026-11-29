import type { Layer } from "../layers.js"
import { median, numbered } from "./marks.js"

const percent = 100

export const waterfall = {
  "wf-fill": (layers: readonly Layer[]) => {
    const bars = numbered(layers, "Bar")
      .map(({ box }) => box)
      .toSorted((a, b) => a.x - b.x)
    const pitches = bars.slice(1).map((next, i) => next.x - bars[i]!.x)
    return bars.length < 2 ? [] : [(median(bars.map(({ w }) => w)) / median(pitches)) * percent]
  },
  "wf-bars": (layers: readonly Layer[]) => [numbered(layers, "Bar").length],
}
