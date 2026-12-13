import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

const neighbourBodies = (layers: readonly Layer[]) => {
  const named = itemsOf(layers, "Neighbour")
  const ids = new Set(named.map(({ id }) => id))
  return named.filter(({ parent }) => parent === undefined || !ids.has(parent))
}

export const systemContext = {
  "system-context-target-width": (layers: readonly Layer[]) => {
    const target = layers.find(({ name }) => name === "System in scope")
    const widths = neighbourBodies(layers).map(({ box }) => box.w)
    return target === undefined || widths.length === 0 ? [] : [(target.box.w / median(widths)) * 100]
  },
}
