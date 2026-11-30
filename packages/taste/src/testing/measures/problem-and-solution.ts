import type { Layer } from "../layers.js"

const side = (layers: readonly Layer[], role: "Problem" | "Solution") =>
  layers.filter(({ name }) => new RegExp(`^${role} \\d+$`).test(name))

const spanOf = (points: readonly Layer[]) => {
  const left = Math.min(...points.map(({ box }) => box.x))
  const right = Math.max(...points.map(({ box }) => box.x + box.w))
  return { left, right, width: right - left }
}

export const problemAndSolution = {
  "problem-solution-balance": (layers: readonly Layer[]) => {
    const problems = side(layers, "Problem")
    const solutions = side(layers, "Solution")
    if (problems.length === 0 || solutions.length === 0) return []
    const widths = [spanOf(problems).width, spanOf(solutions).width]
    return [(Math.min(...widths) / Math.max(...widths)) * 100]
  },
  "problem-solution-points": (layers: readonly Layer[]) => [
    side(layers, "Problem").length,
    side(layers, "Solution").length,
  ],
  "problem-solution-gutter-share": (layers: readonly Layer[]) => {
    const block = layers.find(({ name }) => name === "Problem and solution")
    const problems = side(layers, "Problem")
    const solutions = side(layers, "Solution")
    if (block === undefined || problems.length === 0 || solutions.length === 0) return []
    return [((spanOf(solutions).left - spanOf(problems).right) / block.box.w) * 100]
  },
}
