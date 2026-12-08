import type { Layer } from "../../../../testing/layers.js"

export const bubbleMap = {
  "bubble-map-geometry": (layers: readonly Layer[]) => {
    const land = layers.filter(({ name }) => name.startsWith("Region: "))
    const width = Math.max(...land.map(({ box }) => box.x + box.w)) - Math.min(...land.map(({ box }) => box.x))
    const bubbles = layers.filter(({ name }) => name.startsWith("Bubble: ") && name.endsWith(" circle"))
    return land.length === 0 || bubbles.length === 0
      ? []
      : [(100 * Math.max(...bubbles.map(({ box }) => box.w))) / width]
  },
}
