import { counts } from "../../tree/index.js"
import { figureFacts } from "./facts.js"
import type { Shape } from "./mesh-machine-kit.js"
import { type Pair, refuse } from "./mesh-math.js"

export const pathFacts = counts({ mostCircles: 8, mostPoints: 64, fewestLinks: 4, mostLinks: 400, mostPhase: 1000 })

export type Piece =
  | { readonly line: true; readonly from: Pair; readonly to: Pair; readonly length: number }
  | {
      readonly line: false
      readonly center: Pair
      readonly radius: number
      readonly start: number
      readonly sweep: number
      readonly length: number
    }

export type ChainPath = {
  readonly closed: boolean
  readonly length: number
  readonly pieces: readonly Piece[]
  readonly at: (s: number) => Pair
}

const fullTurn = 2 * Math.PI
const isNumber = (value: unknown, least: number, most: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= least && value <= most

function rows(shape: Shape, key: string, width: number, fewest: number, most: number, form: string) {
  const raw = shape[key]
  if (!Array.isArray(raw) || raw.length < fewest || raw.length > most)
    refuse(`a chain needs ${key} as a list of ${String(fewest)} to ${String(most)} ${form} entries`)
  return (raw as readonly unknown[]).map((row) => {
    if (
      !Array.isArray(row) ||
      row.length !== width ||
      !row.every((value) => isNumber(value, -figureFacts.reach, figureFacts.reach))
    )
      refuse(
        `give each chain ${key} entry as ${form}, each number from -${String(figureFacts.reach)} to ${String(figureFacts.reach)}`,
      )
    return row as readonly number[]
  })
}

const line = (from: Pair, to: Pair): Piece => ({
  line: true,
  from,
  to,
  length: Math.hypot(to[0] - from[0], to[1] - from[1]),
})

function wrapped(shape: Shape): readonly Piece[] {
  const given = rows(shape, "circles", figureFacts.triple, 2, pathFacts.mostCircles, "[x, y, radius]")
  if (given.some((row) => row[2]! < figureFacts.smallest))
    refuse(`give each chain circle a radius from ${String(figureFacts.smallest)} up`)
  const area = given.reduce((sum, [x, y], at) => {
    const [nx, ny] = given[(at + 1) % given.length]!
    return sum + x! * ny! - nx! * y!
  }, 0)
  const circles = area < 0 ? [...given].reverse() : given
  const count = circles.length
  const headings = circles.map(([ax, ay, ar], at) => {
    const [bx, by, br] = circles[(at + 1) % count]!
    const apart = Math.hypot(bx! - ax!, by! - ay!)
    if (apart <= Math.abs(br! - ar!) + figureFacts.smallest)
      refuse(
        `chain circles ${String(at + 1)} and ${String(((at + 1) % count) + 1)} sit inside each other: move their centres apart`,
      )
    return Math.atan2(by! - ay!, bx! - ax!) - Math.asin((br! - ar!) / apart)
  })
  const order = "list the chain circles in order round the loop, each one on the outside of the loop"
  const outside = circles.every(([ax, ay], at) => {
    const [bx, by] = circles[(at + 1) % count]!,
      [cx, cy] = circles[(at + 2) % count]!
    return count < figureFacts.triple || (bx! - ax!) * (cy! - by!) - (by! - ay!) * (cx! - bx!) > 0
  })
  if (!outside) refuse(order)
  const pieces = circles.flatMap(([x, y, r], at): Piece[] => {
    const enter = headings[(at + count - 1) % count]! - Math.PI / 2
    const leave = headings[at]! - Math.PI / 2
    const sweep = (((leave - enter) % fullTurn) + fullTurn) % fullTurn
    const [nx, ny, nr] = circles[(at + 1) % count]!
    return [
      { line: false, center: [x!, y!], radius: r!, start: enter, sweep, length: r! * sweep },
      line(
        [x! + r! * Math.cos(leave), y! + r! * Math.sin(leave)],
        [nx! + nr! * Math.cos(leave), ny! + nr! * Math.sin(leave)],
      ),
    ]
  })
  const turned = pieces.reduce((sum, piece) => sum + (piece.line ? 0 : piece.sweep), 0)
  if (Math.abs(turned - fullTurn) > figureFacts.slack) refuse(order)
  return pieces
}

function traced(shape: Shape): { pieces: readonly Piece[]; closed: boolean } {
  const given = rows(shape, "points", 2, 2, pathFacts.mostPoints, "[x, y]")
  if (shape.closed !== undefined && typeof shape.closed !== "boolean") refuse("a chain takes closed as true or false")
  const closed = shape.closed === true
  if (closed && given.length < figureFacts.triple) refuse("a closed chain needs at least 3 points")
  const corners = given.map(([x, y]): Pair => [x!, y!])
  const pieces = corners
    .slice(0, closed ? undefined : -1)
    .map((from, at) => line(from, corners[(at + 1) % corners.length]!))
  if (pieces.some((piece) => piece.length < figureFacts.smallest))
    refuse("this chain has two neighbouring points in the same place: remove one")
  return { pieces, closed }
}

export function chainPath(shape: Shape): ChainPath {
  if ((shape.circles === undefined) === (shape.points === undefined))
    refuse("a chain needs circles as [[x, y, radius], ...] round sprockets, or points as [[x, y], ...], one of the two")
  if (shape.circles !== undefined && shape.closed !== undefined)
    refuse("a chain round circles is always closed: drop closed")
  const { pieces, closed } = shape.circles === undefined ? traced(shape) : { pieces: wrapped(shape), closed: true }
  const length = pieces.reduce((sum, piece) => sum + piece.length, 0)
  const at = (s: number): Pair => {
    let left = closed ? ((s % length) + length) % length : Math.max(0, Math.min(length, s))
    for (const piece of pieces) {
      if (left <= piece.length || piece === pieces.at(-1)) {
        const t = piece.length ? Math.min(1, left / piece.length) : 0
        if (piece.line)
          return [piece.from[0] + (piece.to[0] - piece.from[0]) * t, piece.from[1] + (piece.to[1] - piece.from[1]) * t]
        const angle = piece.start + piece.sweep * t
        return [piece.center[0] + piece.radius * Math.cos(angle), piece.center[1] + piece.radius * Math.sin(angle)]
      }
      left -= piece.length
    }
    return [0, 0]
  }
  return { closed, length, pieces, at }
}
