import type { Layer } from "../../../../testing/layers.js"

const exhibitLayers = (layers: readonly Layer[]) =>
  layers.filter(
    ({ name }) =>
      name === "Map background" ||
      name.startsWith("Pin: ") ||
      name.startsWith("Site key: ") ||
      name === "Attribution" ||
      name === "Inset title" ||
      name === "Unmapped",
  )

function envelope(layers: readonly Layer[]) {
  const left = Math.min(...layers.map(({ box }) => box.x))
  const top = Math.min(...layers.map(({ box }) => box.y))
  const right = Math.max(...layers.map(({ box }) => box.x + box.w))
  const bottom = Math.max(...layers.map(({ box }) => box.y + box.h))
  return { w: right - left, h: bottom - top }
}

export const locationMap = {
  "location-map-exhibit-proportion": (layers: readonly Layer[]) => {
    const exhibit = exhibitLayers(layers)
    const { w, h } = envelope(exhibit)
    return exhibit.length === 0 || h === 0 ? [] : [w / h]
  },
  "location-map-main-map-width-share": (layers: readonly Layer[]) => {
    const main = layers.find(({ name }) => name === "Main map")
    const background = layers.find(({ name, parent }) => name === "Map background" && parent === main?.id)
    const land = layers.find(({ name, parent }) => name === "Land" && parent === background?.id)
    const exhibit = exhibitLayers(layers)
    const { w } = envelope(exhibit)
    return land === undefined || exhibit.length === 0 || w === 0 ? [] : [land.box.w / w]
  },
}
