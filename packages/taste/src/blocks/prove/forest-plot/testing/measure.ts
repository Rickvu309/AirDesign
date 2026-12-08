import type { Layer } from "../../../../testing/layers.js"

export const forestPlot = {
  "forest-plot-axis-share": (layers: readonly Layer[]) => {
    const axis = layers.find(({ name }) => name === "Effect axis")
    const rows = layers.find(({ name }) => name === "Rows")
    return axis === undefined || rows === undefined ? [] : [(100 * axis.box.w) / rows.box.w]
  },
}
