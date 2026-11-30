import { isText, type Layer } from "../layers.js"
import { itemsOf } from "./marks.js"

export const kpiWithTrend = {
  "kpit-number-size": (layers: readonly Layer[]) =>
    itemsOf(layers, "Number")
      .filter(isText)
      .map(({ fontSize }) => fontSize),
}
