import type { Layer } from "../../../../testing/layers.js"

export const fanChart = {
  "fan-chart-geometry": (layers: readonly Layer[]) => {
    const boundary = layers.find(({ name }) => name === "Forecast boundary")
    const band = layers.find(({ name }) => name === "Upper band: 90%")
    if (boundary === undefined || band === undefined) return []
    return [((band.box.x + band.box.w - boundary.box.x - boundary.box.w / 2) / band.box.w) * 100]
  },
}
