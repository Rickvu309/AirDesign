import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const mostCommon = (values: readonly number[]) =>
  values.toSorted((a, b) => values.filter((each) => each === b).length - values.filter((each) => each === a).length)[0]

export const pyramid = {
  "pyramid-tier-depth-ratio": (layers: readonly Layer[]) => {
    const depths = itemsOf(layers, "Tier").map(({ box }) => box.h)
    return depths.length === 0 ? [] : [Math.min(...depths) / Math.max(...depths)]
  },
  "pyramid-tier-count": (layers: readonly Layer[]) => [itemsOf(layers, "Tier").length],
  "pyramid-name-size": (layers: readonly Layer[]) => {
    const size = mostCommon(
      itemsOf(layers, "Name")
        .filter(isText)
        .map(({ fontSize }) => fontSize),
    )
    return size === undefined ? [] : [size]
  },
}
