import type { Layer } from "../../../../testing/layers.js"
import { median, itemsOf } from "../../../../testing/measures/marks.js"

const named = (layers: readonly Layer[], name: string) => layers.find((layer) => layer.name === name)

export const scatter = {
  "scatter-point-size": (layers: readonly Layer[]) => {
    const points = itemsOf(layers, "Point")
    return points.length === 0 ? [] : [median(points.map(({ box }) => box.w))]
  },
  "scatter-plot-aspect": (layers: readonly Layer[]) => {
    const across = named(layers, "Zero across")
    const up = named(layers, "Zero up")
    return across === undefined || up === undefined || up.box.h === 0 ? [] : [across.box.w / up.box.h]
  },
}
