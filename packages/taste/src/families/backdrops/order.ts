import { type Bounds, type Point, type View, around, cameraOf, everywhere, overlap, screenOf } from "./camera.js"
import { backdropFacts as f } from "./facts.js"
import type { Piece } from "./objects.js"

const stages = ["room", "solid"] as const

const cornersOf = ({ lo, hi }: Piece): readonly Point[] =>
  [lo[0], hi[0]].flatMap((x) => [lo[1], hi[1]].flatMap((y) => [lo[2], hi[2]].map((z): Point => [x, y, z])))

function boundsOf(piece: Piece, view: View): Bounds {
  const seen = cornersOf(piece).map((corner) => cameraOf(corner, view))
  if (seen.some(([, , z]) => z < f.near)) return everywhere
  return around(seen.map((point) => screenOf(point, view)))
}

export function behind(a: Piece, b: Piece, eye: Point): boolean | undefined {
  let [first, second] = [false, false]
  for (const axis of [0, 1, 2]) {
    if (a.hi[axis]! <= b.lo[axis]! + f.touch) {
      const cut = (a.hi[axis]! + b.lo[axis]!) / 2
      if (eye[axis]! >= cut) first = true
      else second = true
    }
    if (b.hi[axis]! <= a.lo[axis]! + f.touch) {
      const cut = (b.hi[axis]! + a.lo[axis]!) / 2
      if (eye[axis]! <= cut) first = true
      else second = true
    }
  }
  return first === second ? undefined : first
}

const distance = (piece: Piece, eye: Point) =>
  Math.hypot(...[0, 1, 2].map((axis) => Math.max(piece.lo[axis]! - eye[axis]!, 0, eye[axis]! - piece.hi[axis]!)))

function solidOrder(pieces: readonly Piece[], view: View): readonly Piece[] {
  const bounds = pieces.map((piece) => boundsOf(piece, view))
  const far = pieces.map((piece) => distance(piece, view.eye))
  const after = pieces.map((): number[] => [])
  const waiting = pieces.map(() => 0)
  pieces.forEach((a, i) => {
    for (let j = i + 1; j < pieces.length; j++) {
      if (!overlap(bounds[i]!, bounds[j]!)) continue
      const first = behind(a, pieces[j]!, view.eye) ?? (far[i]! === far[j]! ? undefined : far[i]! > far[j]!)
      if (first === undefined) continue
      const [from, to] = first ? [i, j] : [j, i]
      after[from]!.push(to)
      waiting[to]! += 1
    }
  })
  const done = pieces.map(() => false)
  const order: Piece[] = []
  while (order.length < pieces.length) {
    const ready = pieces.map((_, at) => at).filter((at) => !done[at] && waiting[at] === 0)
    const pool = ready.length > 0 ? ready : pieces.map((_, at) => at).filter((at) => !done[at])
    const next = pool.reduce((best, at) => (far[at]! > far[best]! ? at : best))
    done[next] = true
    order.push(pieces[next]!)
    for (const to of after[next]!) waiting[to]! -= 1
  }
  return order
}

export function paintOrder(pieces: readonly Piece[], view: View): readonly Piece[] {
  return stages.flatMap((stage) => {
    const staged = pieces.filter((piece) => piece.stage === stage)
    return stage === "solid" ? solidOrder(staged, view) : staged
  })
}
