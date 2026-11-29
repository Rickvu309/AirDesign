import type { Layer } from "../layers.js"
import { median, numbered, spanOf } from "./marks.js"

const percent = 100

export const bar = {
  "bar-category-fill": (layers: readonly Layer[]) => {
    const bars = numbered(layers, "Bar").map(({ box }) => box)
    const centres = bars.map(({ y, h }) => y + h / 2).toSorted((a, b) => a - b)
    const pitches = centres.slice(1).map((centre, i) => centre - centres[i]!)
    return bars.length < 2 ? [] : [(median(bars.map(({ h }) => h)) / median(pitches)) * percent]
  },
  "bar-mark-width-share": (layers: readonly Layer[]) => {
    const marks = numbered(layers, "Bar").map(({ box }) => box)
    const names = numbered(layers, "Name").map(({ box }) => box)
    if (marks.length === 0) return []
    const drawn = spanOf(marks, "x", "w")
    const labelled = spanOf([...marks, ...names], "x", "w")
    return [((drawn.to - drawn.from) / (labelled.to - labelled.from)) * percent]
  },
}
