import type { Layer } from "../../../../testing/layers.js"

export const framework = {
  "framework-element-balance": (layers: readonly Layer[]) => {
    const grid = layers.find(({ name }) => name === "Elements")
    const boxes = layers.filter(({ parent }) => parent === grid?.id).map(({ box }) => box.w * box.h)
    return boxes.length === 0 ? [] : [Math.min(...boxes) / Math.max(...boxes)]
  },
}
