import { isText, type Layer } from "../../../../testing/layers.js"

const devices = (layers: readonly Layer[]) => {
  const row = layers.find(({ name }) => name === "Devices")
  return layers.filter(({ parent }) => row !== undefined && parent === row.id)
}

export const deviceShowcase = {
  "device-showcase-items": (layers: readonly Layer[]) => [devices(layers).length],
  "device-showcase-height-share": (layers: readonly Layer[]) => {
    const block = layers.find(({ name }) => name === "Device showcase")
    const tallest = Math.max(...devices(layers).map(({ box }) => box.h))
    return block === undefined ? [] : [(tallest / block.box.h) * 100]
  },
  "device-showcase-same-scale": (layers: readonly Layer[]) => {
    const heights = devices(layers).map(({ box }) => box.h)
    return heights.length === 0 ? [] : [(Math.min(...heights) / Math.max(...heights)) * 100]
  },
  "device-showcase-gutter-share": (layers: readonly Layer[]) => {
    const found = devices(layers).toSorted((a, b) => a.box.x - b.box.x)
    return found.slice(1).map((device, at) => {
      const before = found[at]!
      return ((device.box.x - (before.box.x + before.box.w)) / before.box.w) * 100
    })
  },
  "device-showcase-caption-size": (layers: readonly Layer[]) =>
    layers.filter(isText).flatMap((layer) => (/^Screen: .+ label$/.test(layer.name) ? [layer.fontSize] : [])),
}
