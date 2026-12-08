import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const mekko = {
  "mekko-geometry": (layers: readonly Layer[]) => {
    const stacks = itemsOf(layers, "Segment").map(({ box }) => box)
    if (stacks.length === 0) return []
    const span = Math.max(...stacks.map(({ x, w }) => x + w)) - Math.min(...stacks.map(({ x }) => x))
    return span > 0 ? [(100 * Math.max(...stacks.map(({ w }) => w))) / span] : []
  },
}
