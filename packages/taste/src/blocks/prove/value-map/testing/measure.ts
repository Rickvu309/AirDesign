import type { Layer } from "../../../../testing/layers.js"

const span = (layers: readonly Layer[]) =>
  Math.max(...layers.map(({ box }) => box.x + box.w)) - Math.min(...layers.map(({ box }) => box.x))

export const valueMap = {
  "value-map-geometry": (layers: readonly Layer[]) => {
    const regions = layers.filter(({ name }) => name.startsWith("Region: "))
    const key = layers.find(({ name }) => name === "Value key")
    return regions.length === 0 || key === undefined ? [] : [(100 * span(regions)) / span([...regions, key])]
  },
}
