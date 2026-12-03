import type { Layer } from "../layers.js"
import { itemsOf } from "./marks.js"

const stages = (layers: readonly Layer[]) => itemsOf(layers, "Chevron")

export const valueChain = {
  "vc-chevron-aspect": (layers: readonly Layer[]) => stages(layers).map(({ box }) => box.w / box.h),
  "vc-stage-width-ratio": (layers: readonly Layer[]) => {
    const widths = stages(layers).map(({ box }) => box.w)
    return widths.length === 0 ? [] : [Math.min(...widths) / Math.max(...widths)]
  },
}
