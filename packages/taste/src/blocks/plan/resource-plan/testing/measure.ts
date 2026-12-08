import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const resourcePlan = {
  "resource-plan-periods": (layers: readonly Layer[]) => [itemsOf(layers, "Period").length],
  "resource-plan-categories": (layers: readonly Layer[]) => [itemsOf(layers, "Category").length],
  "resource-plan-period-width-ratio": (layers: readonly Layer[]) => {
    const widths = itemsOf(layers, "Period").map(({ box }) => box.w)
    return widths.length === 0 ? [] : [Math.min(...widths) / Math.max(...widths)]
  },
}
