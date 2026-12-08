import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const controlChart = {
  "control-chart-geometry": (layers: readonly Layer[]) => {
    const observations = layers.find(({ name }) => name === "Observations")
    if (observations === undefined || observations.box.h === 0) return []
    const upper = itemsOf(layers, "Upper control")
    return itemsOf(layers, "Lower control").flatMap(({ box }, i) => {
      const top = upper[i]?.box.y
      return top === undefined ? [] : [((box.y - top) / observations.box.h) * 100]
    })
  },
}
