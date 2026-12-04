import type { Point } from "@/editing/slide-geometry"

export const drawnGrip = 8
const fingerGrip = 32

export function gripReach(corners: readonly [Point, Point, Point, Point], finger: boolean): number {
  if (!finger) return drawnGrip
  const sides = corners.map((corner, at) => {
    const next = corners[(at + 1) % corners.length]!
    return Math.hypot(next.x - corner.x, next.y - corner.y)
  })
  return Math.max(drawnGrip, Math.min(fingerGrip, Math.min(...sides) / 2))
}
