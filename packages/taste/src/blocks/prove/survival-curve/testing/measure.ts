import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const survivalCurve = {
  "survival-curve-plot-share": (layers: readonly Layer[]) => {
    if (itemsOf(layers, "Group").length !== 2) return []
    const highest = layers.find(({ name }) => name === "Probability gridline 5")
    const lowest = layers.find(({ name }) => name === "Time baseline")
    const counts = itemsOf(layers.filter(isText), "Risk count")
    if (highest === undefined || lowest === undefined || counts.length === 0) return []
    const top = highest.box.y + highest.box.h / 2
    const bottom = lowest.box.y + lowest.box.h / 2
    const baseline = Math.max(...counts.map(({ box, lineTops, fontSize }) => box.y + (lineTops.at(-1) ?? 0) + fontSize))
    return [(100 * (bottom - top)) / (baseline - top)]
  },
}
