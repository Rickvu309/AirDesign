import type { Layer } from "../../../../testing/layers.js"
import { median, itemsOf } from "../../../../testing/measures/marks.js"

const percent = 100
const judged = 1080

export const columnWithLine = {
  "combo-column-fill": (layers: readonly Layer[]) => {
    const columns = itemsOf(layers, "Column")
      .map(({ box }) => box)
      .toSorted((a, b) => a.x - b.x)
    const pitches = columns.slice(1).map((next, i) => next.x - columns[i]!.x)
    return columns.length < 2 ? [] : [(median(columns.map(({ w }) => w)) / median(pitches)) * percent]
  },
  "combo-line-stroke": (layers: readonly Layer[], slide: { readonly h: number }) =>
    layers.flatMap(({ name, stroke }) =>
      name === "Line" && stroke !== undefined ? [(stroke * judged) / slide.h] : [],
    ),
}
