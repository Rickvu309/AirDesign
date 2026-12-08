import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const rangeChart = {
  "range-chart-geometry": (layers: readonly Layer[]) => {
    const axis = layers.find(({ name }) => name === "Value axis")
    const widths = itemsOf(layers, "Range").map(
      ({ id }) => layers.find(({ parent, name }) => parent === id && name === "Fill")?.box.w ?? 0,
    )
    return axis === undefined || widths.length === 0 ? [] : [(100 * Math.max(...widths)) / axis.box.w]
  },
}
