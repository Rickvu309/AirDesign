import type { Layer } from "../../../../testing/layers.js"
import { median, itemsOf } from "../../../../testing/measures/marks.js"

export const slope = {
  "slope-aspect": (layers: readonly Layer[]) => {
    const lines = itemsOf(layers, "Line").filter(({ box }) => box.w > 0)
    return lines.length === 0 ? [] : [median(lines.map(({ box }) => box.h / box.w))]
  },
  "slope-stroke": (layers: readonly Layer[]) =>
    itemsOf(layers, "Line").flatMap(({ stroke }) => (stroke === undefined ? [] : [stroke])),
}
