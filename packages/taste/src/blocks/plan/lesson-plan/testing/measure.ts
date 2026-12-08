import { isText, type Layer } from "../../../../testing/layers.js"

export const lessonPlan = {
  "lesson-plan-opening-pitch": (layers: readonly Layer[]) => {
    const [first, second] = layers
      .filter(isText)
      .filter(({ name }) => name === "Activity")
      .toSorted((a, b) => a.box.y - b.box.y)
    if (first === undefined || second === undefined) return []
    const top = (layer: typeof first) => layer.box.y + (layer.lineTops[0] ?? 0)
    return [((top(second) - top(first)) / first.fontSize) * 100]
  },
}
