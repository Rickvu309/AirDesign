import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const summaryBox = {
  "summary-box-exhibit-proportion": (layers: readonly Layer[]) =>
    layers.filter(({ name }) => name === "Summary").map(({ box }) => box.w / box.h),
  "summary-box-point-lines": (layers: readonly Layer[]) =>
    itemsOf(layers, "Point")
      .filter(isText)
      .map(({ lines }) => lines),
}
