import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const layers = {
  "layers-band-span": (layers: readonly Layer[]) => {
    const root = layers.find(({ name }) => name === "Layers")
    const bands = itemsOf(layers, "Band")
    if (root === undefined || bands.length === 0) return []
    const left = Math.min(...bands.map(({ box }) => box.x))
    const right = Math.max(...bands.map(({ box }) => box.x + box.w))
    return [((right - left) / root.box.w) * 100]
  },
  "layers-band-height-ratio": (layers: readonly Layer[]) => {
    const heights = itemsOf(layers, "Band").map(({ box }) => box.h)
    return heights.length === 0 ? [] : [Math.min(...heights) / Math.max(...heights)]
  },
  "layers-band-name-size": (layers: readonly Layer[]) =>
    itemsOf(layers, "Band name")
      .filter(isText)
      .map(({ fontSize }) => fontSize),
}
