import { figureFacts as f } from "./facts.js"
import { type Flat, type View, circle, convexHull, project } from "./camera.js"
import { type Piece, type Tally, clipped, isRound } from "./depth.js"
import type { Stroke } from "./faces.js"

function faceOf(piece: Piece, end: 0 | 1): readonly Flat[] | undefined {
  if (isRound(piece)) {
    if (piece.part.kind !== "turned" || piece.part.axis !== "z" || piece.ends[end] !== "cap") return
    const {
      c: [x, y],
      r,
    } = end === 0 ? piece.stations[0]! : piece.stations.at(-1)!
    return r > 0 ? circle(x, y, r, end === 0 ? f.samples : f.circleSteps) : undefined
  }
  if (piece.part.kind === "rod" || piece.cuts[2][end]) return
  if (piece.part.kind === "cylinder" && end === 0) {
    const [[x0, x1], [y0, y1]] = piece.bounds
    return circle((x0 + x1) / 2, (y0 + y1) / 2, piece.part.radius, f.samples)
  }
  return piece.ring.map(([x, y]): Flat => [x, y])
}

const areaOf = (points: readonly Flat[]) =>
  points.reduce((sum, [x, y], at) => {
    const [nx, ny] = points[(at + 1) % points.length]!
    return sum + x * ny - nx * y
  }, 0) / 2

export function contactShadows(
  receiver: Piece,
  casters: readonly Piece[],
  view: View,
  tally: Tally,
  reach: number,
): readonly Stroke[] {
  const window = faceOf(receiver, 1)
  if (!window) return []
  tally.work += casters.length
  const [[left, rightEdge], [back, front], [, top]] = receiver.bounds
  const [right, ahead] = [view.sinA + f.shadowFall * view.cosA, f.shadowFall * view.sinA - view.cosA]
  return casters.flatMap((piece) => {
    const [[x0, x1], [y0, y1], [z0, z1]] = piece.bounds
    if (piece.part === receiver.part || Math.abs(z0 - top) > f.slack) return []
    if (x0 >= rightEdge || x1 <= left || y0 >= front || y1 <= back) return []
    const foot = faceOf(piece, 0)
    if (!foot) return []
    tally.work += f.clipWork * foot.length * f.triple * window.length
    const length = reach * Math.min(z1 - top, x1 - x0, y1 - y0)
    const resting = areaOf(clipped(foot, window))
    if (resting <= f.shadowLeast * areaOf(foot)) return []
    const swept = convexHull([...foot, ...foot.map(([x, y]): Flat => [x + right * length, y + ahead * length])])
    const shadow = clipped(swept, window)
    if (areaOf(shadow) - resting <= f.shadowLeast * resting) return []
    return [{ points: shadow.map(([x, y]) => project([x, y, top], view)), closed: true }]
  })
}
