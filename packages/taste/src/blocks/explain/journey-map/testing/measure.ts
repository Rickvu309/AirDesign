import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const journeyMap = {
  "journey-map-phase-count": (layers: readonly Layer[]) => [itemsOf(layers, "Phase").length],
  "journey-map-actions": (layers: readonly Layer[]) => [itemsOf(layers, "Action").length],
  "journey-map-phase-width-ratio": (layers: readonly Layer[]) => {
    const widths = itemsOf(layers, "Phase").map(({ box }) => box.w)
    return widths.length === 0 ? [] : [Math.min(...widths) / Math.max(...widths)]
  },
}
