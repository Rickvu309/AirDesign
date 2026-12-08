import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const calendar = {
  "calendar-days-across": (layers: readonly Layer[]) => [itemsOf(layers, "Weekday").length],
  "calendar-day-width-ratio": (layers: readonly Layer[]) => {
    const widths = itemsOf(layers, "Day slot").map(({ box }) => box.w)
    return widths.length === 0 ? [] : [Math.min(...widths) / Math.max(...widths)]
  },
}
