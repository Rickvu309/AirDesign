import { isText, type Layer } from "../layers.js"
import { median, numbered } from "./marks.js"

const pitches = (layers: readonly Layer[]) => {
  const tops = numbered(layers, "Track")
    .map(({ box }) => box.y)
    .toSorted((a, b) => a - b)
  return tops.slice(1).map((top, at) => top - tops[at]!)
}

const valueSize = (layers: readonly Layer[]) =>
  numbered(layers, "Value")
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
    const bars = numbered(layers, "Bar").map(({ box }) => box.h)
    return steps.length === 0 || bars.length === 0 ? [] : [median(bars) / median(steps)]
  },
}
