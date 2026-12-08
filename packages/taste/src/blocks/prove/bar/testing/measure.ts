import type { Layer } from "../../../../testing/layers.js"
import { narrowClusterGaps } from "../../../../testing/measures/cluster-gap.js"
import { median, itemsOf, spanOf } from "../../../../testing/measures/marks.js"
import { categoryBoxes, seriesMarks } from "../../../../testing/measures/series-marks.js"

const percent = 100

export const bar = {
  "bar-cluster-gap": (layers: readonly Layer[]) => narrowClusterGaps(layers, "horizontal"),
  "bar-category-fill": (layers: readonly Layer[]) => {
    const segments = seriesMarks(layers)
    const bars =
      segments.length === 0
        ? itemsOf(layers, "Bar").map(({ box }) => box)
        : [...categoryBoxes(segments, itemsOf(layers, "Name")).values()]
    const centres = bars.map(({ y, h }) => y + h / 2).toSorted((a, b) => a - b)
    const pitches = centres.slice(1).map((centre, i) => centre - centres[i]!)
    return bars.length < 2 ? [] : [(median(bars.map(({ h }) => h)) / median(pitches)) * percent]
  },
  "bar-mark-width-share": (layers: readonly Layer[]) => {
    const marks = [...itemsOf(layers, "Bar"), ...seriesMarks(layers)].map(({ box }) => box)
    const names = itemsOf(layers, "Name").map(({ box }) => box)
    if (marks.length === 0) return []
    const drawn = spanOf(marks, "x", "w")
    const labelled = spanOf([...marks, ...names], "x", "w")
    return [((drawn.to - drawn.from) / (labelled.to - labelled.from)) * percent]
  },
}
