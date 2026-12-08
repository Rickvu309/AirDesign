import { isText, type Layer } from "../../../../testing/layers.js"
import { median, itemsOf } from "../../../../testing/measures/marks.js"

const pitches = (layers: readonly Layer[]) => {
  const tops = itemsOf(layers, "Track")
    .map(({ box }) => box.y)
    .toSorted((a, b) => a - b)
  return tops.slice(1).map((top, at) => top - tops[at]!)
}

const valueSize = (layers: readonly Layer[]) =>
  itemsOf(layers, "Value")
    .filter(isText)
    .map(({ fontSize }) => fontSize)

export const rankedList = {
  "rank-row-pitch": (layers: readonly Layer[]) => {
    const steps = pitches(layers)
    const sizes = valueSize(layers)
    return steps.length === 0 || sizes.length === 0 ? [] : [median(steps) / median(sizes)]
  },
  "rank-bar-fill": (layers: readonly Layer[]) => {
    const steps = pitches(layers)
    const bars = itemsOf(layers, "Bar").map(({ box }) => box.h)
    return steps.length === 0 || bars.length === 0 ? [] : [median(bars) / median(steps)]
  },
}
