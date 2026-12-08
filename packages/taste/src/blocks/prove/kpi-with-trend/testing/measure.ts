import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const kpiWithTrend = {
  "kpit-number-size": (layers: readonly Layer[]) =>
    itemsOf(layers, "Number")
      .filter(isText)
      .map(({ fontSize }) => fontSize),
}
