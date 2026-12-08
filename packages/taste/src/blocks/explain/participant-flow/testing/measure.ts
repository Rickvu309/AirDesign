import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

export const participantFlow = {
  "participant-flow-arm-slot-fill": (layers: readonly Layer[]) => {
    const arms = itemsOf(layers, "Allocation")
      .filter(isText)
      .map(({ box }) => box)
      .sort((a, b) => a.x - b.x)
    const fills = arms.slice(1).map((right, at) => {
      const left = arms[at]!
      return ((left.w + right.w) / 2 / (right.x + right.w / 2 - left.x - left.w / 2)) * 100
    })
    return fills.length === 0 ? [] : [median(fills)]
  },
}
