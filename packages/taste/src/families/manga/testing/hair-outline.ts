import { pathSegments, type Point } from "@airdesign/doom"

const limit = 0.17

export function reverses(turns: readonly number[]) {
  const total = turns.reduce((sum, turn) => sum + turn, 0)
  return turns.some((turn) => turn * Math.sign(total) < -limit)
}

export function doublesBack(d: string) {
  const edges = pathSegments(d)
  return edges.some((edge, i) => {
    const prev = edges[i - 1]
    if (edge.kind !== "cubic" || !prev || prev.kind === "close") return false
    const a = prev.to
    const dx = edge.to.x - a.x
    const dy = edge.to.y - a.y
    if (dx === 0 && dy === 0) return edge.c1.x !== a.x || edge.c1.y !== a.y || edge.c2.x !== a.x || edge.c2.y !== a.y
    const turns: number[] = []
    let step: Point | undefined
    let from = a
    for (let j = 1; j <= 16; j++) {
      const t = j / 16
      const u = 1 - t
      const at = (k: "x" | "y") =>
        u * u * u * a[k] + 3 * u * u * t * edge.c1[k] + 3 * u * t * t * edge.c2[k] + t * t * t * edge.to[k]
      const to = { x: at("x"), y: at("y") }
      const x = to.x - from.x
      const y = to.y - from.y
      if (x * dx + y * dy < -Math.sin(limit) * Math.hypot(dx, dy) * Math.hypot(x, y)) return true
      if (step) turns.push(Math.atan2(step.x * y - step.y * x, step.x * x + step.y * y))
      step = { x, y }
      from = to
    }
    return reverses(turns)
  })
}
