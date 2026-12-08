import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const gapAnalysis = {
  "gap-analysis-exhibit-proportion": (layers: readonly Layer[]) => {
    const exhibit = layers.find(({ name }) => name === "Gap exhibit")
    return exhibit === undefined || exhibit.box.h === 0 ? [] : [exhibit.box.w / exhibit.box.h]
  },
  "gap-analysis-bar-height-share": (layers: readonly Layer[]) => {
    const baseline = layers.find(({ name }) => name === "Zero baseline")
    const rows = itemsOf(layers, "Outcome").length
    if (baseline === undefined || baseline.box.h === 0 || rows === 0) return []
    const pitch = baseline.box.h / rows
    return itemsOf(layers, "Current bar").flatMap(({ name, box }) => {
      const target = layers.find((layer) => layer.name === name.replace(/^Current bar:/u, "Target bar:"))
      return target === undefined ? [] : [(box.h + target.box.h) / pitch]
    })
  },
}
