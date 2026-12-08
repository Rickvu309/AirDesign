import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

export const bumpChart = {
  "bump-row-pitch": (layers: readonly Layer[]) => {
    const rows = itemsOf(layers, "Start name")
    const tops = rows.map(({ box }) => box.y).toSorted((a, b) => a - b)
    const pitches = tops.slice(1).map((top, at) => top - tops[at]!)
    const sizes = layers
      .filter((layer) => layer.name === "Name" && rows.some(({ id }) => id === layer.parent))
      .filter(isText)
      .map(({ fontSize }) => fontSize)
    return pitches.length === 0 || sizes.length === 0 ? [] : [median(pitches) / median(sizes)]
  },
}
