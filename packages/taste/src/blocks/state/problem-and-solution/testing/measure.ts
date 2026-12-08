import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const spanOf = (points: readonly Layer[]) => {
  const left = Math.min(...points.map(({ box }) => box.x))
  const right = Math.max(...points.map(({ box }) => box.x + box.w))
  return { left, right, width: right - left }
}

export const problemAndSolution = {
  "problem-solution-balance": (layers: readonly Layer[]) => {
    const problems = itemsOf(layers, "Problem")
    const solutions = itemsOf(layers, "Solution")
    if (problems.length === 0 || solutions.length === 0) return []
    const widths = [spanOf(problems).width, spanOf(solutions).width]
    return [(Math.min(...widths) / Math.max(...widths)) * 100]
  },
  "problem-solution-points": (layers: readonly Layer[]) => [
    itemsOf(layers, "Problem").length,
    itemsOf(layers, "Solution").length,
  ],
  "problem-solution-gutter-share": (layers: readonly Layer[]) => {
    const block = layers.find(({ name }) => name === "Problem and solution")
    const problems = itemsOf(layers, "Problem")
    const solutions = itemsOf(layers, "Solution")
    if (block === undefined || problems.length === 0 || solutions.length === 0) return []
    return [((spanOf(solutions).left - spanOf(problems).right) / block.box.w) * 100]
  },
}
