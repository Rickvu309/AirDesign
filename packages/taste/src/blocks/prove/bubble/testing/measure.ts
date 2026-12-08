import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const percent = 100

const named = (layers: readonly Layer[], name: string) => layers.find((layer) => layer.name === name)

export const bubble = {
  "bubble-largest-share": (layers: readonly Layer[]) => {
    const circles = itemsOf(layers, "Bubble").filter(({ name }) => name.endsWith(" circle"))
    const up = named(layers, "Zero up")
    return circles.length === 0 || up === undefined || up.box.h === 0
      ? []
      : [(Math.max(...circles.map(({ box }) => box.w)) / up.box.h) * percent]
  },
  "bubble-plot-aspect": (layers: readonly Layer[]) => {
    const across = named(layers, "Zero across")
    const up = named(layers, "Zero up")
    return across === undefined || up === undefined || up.box.h === 0 ? [] : [across.box.w / up.box.h]
  },
}
