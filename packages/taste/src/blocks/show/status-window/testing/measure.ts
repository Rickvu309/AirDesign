import type { Layer } from "../../../../testing/layers.js"

export const statusWindow = {
  "status-window-header-step": (layers: readonly Layer[]) => {
    const header = layers.find(({ name }) => name === "Header")?.fontSize
    const body = layers.find(({ name }) => name === "Frame")?.fontSize
    return header === undefined || body === undefined ? [] : [header / body]
  },
}
