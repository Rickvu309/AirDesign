import { isText, type Layer } from "../layers.js"

const named = (layers: readonly Layer[], pattern: RegExp) => layers.filter(({ name }) => pattern.test(name))

export const layers = {
  "layers-band-span": (layers: readonly Layer[]) => {
    const root = layers.find(({ name }) => name === "Layers")
    const bands = named(layers, /^Band \d+$/)
    if (root === undefined || bands.length === 0) return []
    const left = Math.min(...bands.map(({ box }) => box.x))
    const right = Math.max(...bands.map(({ box }) => box.x + box.w))
    return [((right - left) / root.box.w) * 100]
  },
  "layers-band-height-ratio": (layers: readonly Layer[]) => {
    const heights = named(layers, /^Band \d+$/).map(({ box }) => box.h)
    return heights.length === 0 ? [] : [Math.min(...heights) / Math.max(...heights)]
  },
  "layers-band-name-size": (layers: readonly Layer[]) =>
    named(layers, /^Band name \d+$/)
      .filter(isText)
      .map(({ fontSize }) => fontSize),
}
