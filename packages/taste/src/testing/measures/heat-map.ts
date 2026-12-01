import { isText, type Layer } from "../layers.js"
import { itemsOf } from "./marks.js"

export const heatMap = {
  "heat-value-size": (layers: readonly Layer[]) =>
    itemsOf(layers, "Cell")
      .filter(isText)
      .filter(({ chars }) => chars.trim() !== "")
      .map(({ fontSize, box }) => fontSize / box.h),
}
