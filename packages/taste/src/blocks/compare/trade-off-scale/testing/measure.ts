import type { Layer } from "../../../../testing/layers.js"
import { spanOf } from "../../../../testing/measures/marks.js"

export const tradeOffScale = {
  "trade-off-scale-exhibit-proportion": (layers: readonly Layer[]) => {
    const parents = new Set(
      layers.filter(({ name }) => name === "Scale" || name === "Scale labels").map(({ id }) => id),
    )
    const boxes = layers.filter(({ parent }) => parent !== undefined && parents.has(parent)).map(({ box }) => box)
    if (boxes.length === 0) return []
    const across = spanOf(boxes, "x", "w")
    const down = spanOf(boxes, "y", "h")
    return [(across.to - across.from) / (down.to - down.from)]
  },
  "trade-off-scale-marker-width-share": (layers: readonly Layer[]) => {
    const track = layers.find(({ name }) => name === "Track")
    const mark = layers.find(({ name }) => name === "Selected mark")
    return track === undefined || mark === undefined ? [] : [(mark.box.w / track.box.w) * 100]
  },
}
