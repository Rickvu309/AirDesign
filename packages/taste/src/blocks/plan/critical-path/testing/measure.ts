import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const tasks = (layers: readonly Layer[]) => itemsOf(layers, "Task").filter(({ shape }) => shape === "rect")

export const criticalPath = {
  "critical-path-tasks": (layers: readonly Layer[]) => [tasks(layers).length],
  "critical-path-critical-share": (layers: readonly Layer[]) => {
    const activities = tasks(layers)
    return [
      (activities.filter(({ stroke, dash }) => stroke !== undefined && dash === "solid").length / activities.length) *
        100,
    ]
  },
}
