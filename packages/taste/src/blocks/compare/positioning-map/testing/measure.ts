import type { Layer } from "../../../../testing/layers.js"

export const positioningMap = {
  "positioning-map-exhibit-proportion": (layers: readonly Layer[]) => {
    const map = layers.find(({ name }) => name === "Map axes")
    return map === undefined || map.box.h === 0 ? [] : [map.box.w / map.box.h]
  },
  "positioning-map-axis-width-share": (layers: readonly Layer[]) => {
    const map = layers.find(({ name }) => name === "Map axes")
    const axis = layers.find(({ name }) => name === "Charge time baseline")
    return map === undefined || axis === undefined || map.box.w === 0 ? [] : [axis.box.w / map.box.w]
  },
}
