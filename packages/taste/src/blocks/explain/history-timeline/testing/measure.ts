import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

export const historyTimeline = {
  "history-events-per-line": (layers: readonly Layer[]) => [itemsOf(layers, "Marker").length],
  "history-date-size": (layers: readonly Layer[]) => {
    const sizes = itemsOf(layers, "Date")
      .filter(isText)
      .map(({ fontSize }) => fontSize)
    if (sizes.length === 0) return []
    const counts = new Map<number, number>()
    for (const size of sizes) counts.set(size, (counts.get(size) ?? 0) + 1)
    return [[...counts].reduce((most, each) => (each[1] > most[1] ? each : most))[0]]
  },
}
