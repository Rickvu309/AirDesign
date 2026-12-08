import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

export const disclaimer = {
  "disclaimer-exhibit-proportion": (layers: readonly Layer[]) => {
    const exhibit = layers.find(({ name }) => name === "Disclaimer")
    return exhibit === undefined ? [] : [exhibit.box.w / exhibit.box.h]
  },
  "disclaimer-line-pitch": (layers: readonly Layer[]) => {
    const pitch = itemsOf(layers.filter(isText), "Notice text").flatMap(({ lineTops, fontSize }) =>
      lineTops.slice(1).map((top, at) => (top - lineTops[at]!) / fontSize),
    )
    return pitch.length === 0 ? [] : [median(pitch)]
  },
}
