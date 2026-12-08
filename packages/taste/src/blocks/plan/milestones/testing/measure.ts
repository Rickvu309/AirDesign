import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, spanOf } from "../../../../testing/measures/marks.js"

export const milestones = {
  "milestones-per-track": (layers: readonly Layer[]) => {
    const marks = itemsOf(layers, "Marker")
    return marks.length === 0 ? [] : [marks.length]
  },
  "milestones-track-span": (layers: readonly Layer[]) => {
    const track = layers.find(({ name }) => name === "Track")
    if (track === undefined) return []
    const { from, to } = spanOf(
      layers.map(({ box }) => box),
      "x",
      "w",
    )
    return [(track.box.w / (to - from)) * 100]
  },
}
