import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, spanOf } from "../../../../testing/measures/marks.js"

const timeline = (layers: readonly Layer[]) => layers.find(({ name }) => name === "Periods")

export const roadmap = {
  "roadmap-timeline-width-share": (layers: readonly Layer[]) => {
    const time = timeline(layers)
    const body = [...itemsOf(layers, "Band"), ...itemsOf(layers, "Name")]
    if (time === undefined || body.length === 0) return []
    const { from, to } = spanOf(
      [time, ...body].map(({ box }) => box),
      "x",
      "w",
    )
    return [(time.box.w / (to - from)) * 100]
  },
  "roadmap-time-header-height-share": (layers: readonly Layer[]) => {
    const time = timeline(layers)
    const bands = itemsOf(layers, "Band")
    if (time === undefined || bands.length === 0) return []
    const { to } = spanOf(
      bands.map(({ box }) => box),
      "y",
      "h",
    )
    return [(time.box.h / (to - time.box.y)) * 100]
  },
}
