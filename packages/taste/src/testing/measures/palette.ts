import type { Layer } from "../layers.js"

const swatches = (layers: readonly Layer[]) => layers.filter(({ name }) => /^Colour: .+ swatch$/.test(name))

export const palette = {
  "palette-swatch-balance": (layers: readonly Layer[]) => {
    const areas = swatches(layers).map(({ box }) => box.w * box.h)
    return areas.length === 0 ? [] : [(Math.min(...areas) / Math.max(...areas)) * 100]
  },
}
