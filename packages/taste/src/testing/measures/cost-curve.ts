import type { Layer } from "../layers.js"
import { itemsOf } from "./marks.js"

const percent = 100

export const costCurve = {
  "cc-rising": (layers: readonly Layer[]) => {
    const bars = itemsOf(layers, "Bar")
      .map(({ box }) => box)
      .toSorted((a, b) => a.x - b.x)
    const pairs = bars.slice(1).map((next, at) => next.h >= bars[at]!.h)
    return pairs.length === 0 ? [] : [(pairs.filter(Boolean).length / pairs.length) * percent]
  },
}
