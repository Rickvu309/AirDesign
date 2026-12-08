import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const tornado = {
  "tornado-geometry": (layers: readonly Layer[]) => {
    const axis = layers.find(({ name }) => name === "Value axis")
    const reference = layers.find(({ name }) => name === "Reference line")
    if (axis === undefined || reference === undefined) return []
    const base = reference.box.x + reference.box.w / 2
    const outcome = (mark: Layer | undefined) => {
      if (mark === undefined) return base
      const { x, w } = mark.box
      return Math.abs(x - base) > Math.abs(x + w - base) ? x : x + w
    }
    const spans = itemsOf(layers, "Assumption").map(({ name }) => {
      const key = name.slice("Assumption: ".length)
      const low = layers.find(({ name }) => name === `Decrease: ${key}`)
      const high = layers.find(({ name }) => name === `Increase: ${key}`)
      return Math.abs(outcome(high) - outcome(low))
    })
    return spans.length === 0 ? [] : [(100 * Math.max(...spans)) / axis.box.w]
  },
}
