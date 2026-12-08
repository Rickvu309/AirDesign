import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, spanOf } from "../../../../testing/measures/marks.js"

const percent = 100

function unionOf(layers: readonly Layer[]) {
  const boxes = itemsOf(layers, "Area").map(({ box }) => box)
  if (boxes.length === 0) return undefined
  const across = spanOf(boxes, "x", "w")
  const down = spanOf(boxes, "y", "h")
  return { w: across.to - across.from, h: down.to - down.from }
}

export const area = {
  "area-aspect": (layers: readonly Layer[]) => {
    const union = unionOf(layers)
    return union === undefined ? [] : [union.w / union.h]
  },
  "area-width-share": (layers: readonly Layer[], slide: { readonly w: number }) => {
    const union = unionOf(layers)
    return union === undefined ? [] : [(union.w / slide.w) * percent]
  },
}
