import type { Point } from "./svg-read.js"
import type { Segment } from "./vector-path.js"

type Cubic = Extract<Segment, { kind: "cubic" }>

const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

function split(from: Point, s: Cubic, t: number): readonly [Point, Cubic, Cubic] {
  const a = lerp(from, s.c1, t)
  const b = lerp(s.c1, s.c2, t)
  const c = lerp(s.c2, s.to, t)
  const d = lerp(a, b, t)
  const e = lerp(b, c, t)
  const f = lerp(d, e, t)
  return [f, { kind: "cubic", c1: a, c2: d, to: f }, { kind: "cubic", c1: e, c2: c, to: s.to }]
}

const samples = 48

function lengths(from: Point, s: Cubic): readonly number[] {
  const at = (t: number) => {
    const u = 1 - t
    return {
      x: u * u * u * from.x + 3 * u * u * t * s.c1.x + 3 * u * t * t * s.c2.x + t * t * t * s.to.x,
      y: u * u * u * from.y + 3 * u * u * t * s.c1.y + 3 * u * t * t * s.c2.y + t * t * t * s.to.y,
    }
  }
  const out = [0]
  let last = from
  for (let i = 1; i <= samples; i += 1) {
    const next = at(i / samples)
    out.push(out.at(-1)! + distance(last, next))
    last = next
  }
  return out
}

function tAt(table: readonly number[], want: number): number {
  const i = table.findIndex((length) => length >= want)
  if (i <= 0) return i === 0 ? 0 : 1
  const before = table[i - 1]!
  const span = table[i]! - before
  return (i - 1 + (span === 0 ? 0 : (want - before) / span)) / samples
}

function trimmed(from: Point, s: Segment, start: number, end: number): readonly [Point, Segment] | undefined {
  if (s.kind === "close" || s.kind === "move") return undefined
  if (s.kind === "line") {
    const length = distance(from, s.to)
    if (length <= start + end) return undefined
    return [lerp(from, s.to, start / length), { kind: "line", to: lerp(from, s.to, 1 - end / length) }]
  }
  const curve = s as Cubic
  const table = lengths(from, curve)
  const total = table.at(-1)!
  if (total <= start + end) return undefined
  const tail = start > 0 ? split(from, curve, tAt(table, start)) : undefined
  const begin = tail?.[0] ?? from
  const rest = tail?.[2] ?? curve
  if (end <= 0) return [begin, rest]
  const kept = lengths(begin, rest)
  return [begin, split(begin, rest, tAt(kept, kept.at(-1)! - end))[1]]
}

const runsOf = (segments: readonly Segment[]): Segment[][] => {
  const runs: Segment[][] = []
  for (const s of segments) {
    if (s.kind === "move" || runs.length === 0) runs.push([])
    runs.at(-1)!.push(s)
  }
  return runs
}

export function buttEnds(segments: readonly Segment[], by: number): readonly Segment[] {
  if (by <= 0) return segments
  return runsOf(segments).flatMap((run) => {
    const [head, ...body] = run
    if (head?.kind !== "move" || body.length === 0 || body.some((s) => s.kind === "close")) return run
    const lastAt = body.length - 1
    const starts = [head.to, ...body.slice(0, -1).map((s) => (s.kind === "close" ? head.to : s.to))]
    if (lastAt === 0) {
      const one = trimmed(head.to, body[0]!, by, by)
      return one === undefined ? run : [{ kind: "move", to: one[0] }, one[1]]
    }
    const first = trimmed(head.to, body[0]!, by, 0)
    const last = trimmed(starts[lastAt]!, body[lastAt]!, 0, by)
    if (first === undefined || last === undefined) return run
    return [{ kind: "move", to: first[0] }, first[1], ...body.slice(1, lastAt), last[1]]
  })
}

type Piece = {
  readonly from: Point
  readonly to: Point
  readonly curve?: Cubic
  readonly table?: readonly number[]
  readonly length: number
}

function piecesOf(run: readonly Segment[]): readonly Piece[] {
  const [head] = run
  if (head?.kind !== "move") return []
  let at = head.to
  return run.slice(1).flatMap((s): Piece[] => {
    const from = at
    if (s.kind === "move") return []
    if (s.kind === "cubic") {
      at = s.to
      const table = lengths(from, s)
      return [{ from, to: s.to, curve: s, table, length: table.at(-1)! }]
    }
    at = s.kind === "close" ? head.to : s.to
    return [{ from, to: at, length: distance(from, at) }]
  })
}

const lengthOf = (pieces: readonly Piece[]) => pieces.reduce((total, piece) => total + piece.length, 0)

export const pathLength = (segments: readonly Segment[]) =>
  runsOf(segments).reduce((total, run) => total + lengthOf(piecesOf(run)), 0)

function between(pieces: readonly Piece[], a: number, b: number): Segment[] {
  const out: Segment[] = []
  let start = 0
  for (const piece of pieces) {
    const [lo, hi] = [Math.max(a, start), Math.min(b, start + piece.length)]
    if (hi > lo + 1e-9) {
      const [u0, u1] = [lo - start, hi - start]
      if (piece.curve === undefined) {
        if (out.length === 0) out.push({ kind: "move", to: lerp(piece.from, piece.to, u0 / piece.length) })
        out.push({ kind: "line", to: lerp(piece.from, piece.to, u1 / piece.length) })
      } else {
        const [t0, t1] = [tAt(piece.table!, u0), tAt(piece.table!, u1)]
        const [begin, , rest] = t0 > 0 ? split(piece.from, piece.curve, t0) : [piece.from, piece.curve, piece.curve]
        const part = t0 < 1 && t1 < 1 ? split(begin, rest, (t1 - t0) / (1 - t0))[1] : rest
        if (out.length === 0) out.push({ kind: "move", to: begin })
        out.push(part)
      }
    }
    start += piece.length
  }
  return out
}

export function dashed(segments: readonly Segment[], pattern: readonly number[], offset: number): readonly Segment[] {
  const period = pattern.reduce((total, n) => total + n, 0)
  if (!(period > 0)) return segments
  return runsOf(segments).flatMap((run) => {
    const pieces = piecesOf(run)
    const total = lengthOf(pieces)
    const spans: [number, number][] = []
    let at = -(((offset % period) + period) % period)
    for (let i = 0; at < total; i += 1) {
      const size = pattern[i % pattern.length]!
      if (i % 2 === 0 && at + size > 0) spans.push([Math.max(0, at), Math.min(total, at + size)])
      at += size
    }
    const closed = run.some((s) => s.kind === "close")
    const first = spans[0]
    const last = spans.at(-1)
    if (closed && spans.length > 1 && first![0] <= 1e-9 && last![1] >= total - 1e-9) {
      spans.shift()
      const joined = [...between(pieces, last![0], last![1]), ...between(pieces, first![0], first![1]).slice(1)]
      return [...spans.slice(0, -1).flatMap(([a, b]) => between(pieces, a, b)), ...joined]
    }
    return spans.flatMap(([a, b]) => between(pieces, a, b))
  })
}

function pointAt(piece: Piece, t: number): readonly [Point, Point] {
  if (piece.curve === undefined)
    return [lerp(piece.from, piece.to, t), { x: piece.to.x - piece.from.x, y: piece.to.y - piece.from.y }]
  const { c1, c2, to } = piece.curve
  const p0 = piece.from
  const u = 1 - t
  const point = {
    x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * to.x,
    y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * to.y,
  }
  const turn = {
    x: 3 * u * u * (c1.x - p0.x) + 6 * u * t * (c2.x - c1.x) + 3 * t * t * (to.x - c2.x),
    y: 3 * u * u * (c1.y - p0.y) + 6 * u * t * (c2.y - c1.y) + 3 * t * t * (to.y - c2.y),
  }
  return [point, Math.hypot(turn.x, turn.y) > 1e-9 ? turn : { x: to.x - p0.x, y: to.y - p0.y }]
}

const outlineStep = 12
const outlinePoints = 240

export function outlined(segments: readonly Segment[], half: number): readonly Segment[] | undefined {
  let points = 0
  const shapes = runsOf(segments).map((run) => {
    if (run.some((s) => s.kind === "close")) return undefined
    const pieces = piecesOf(run)
    const left: Point[] = []
    const right: Point[] = []
    pieces.forEach((piece, at) => {
      const count = piece.curve === undefined ? 1 : Math.min(24, Math.max(4, Math.ceil(piece.length / outlineStep)))
      for (let i = at === 0 ? 0 : 1; i <= count; i += 1) {
        const [point, turn] = pointAt(piece, i / count)
        const size = Math.hypot(turn.x, turn.y) || 1
        const normal = { x: (-turn.y / size) * half, y: (turn.x / size) * half }
        left.push({ x: point.x + normal.x, y: point.y + normal.y })
        right.push({ x: point.x - normal.x, y: point.y - normal.y })
      }
    })
    points += left.length * 2
    const ring = [...left, ...right.reverse()]
    return ring.length < 3
      ? undefined
      : [
          { kind: "move", to: ring[0]! },
          ...ring.slice(1).map((to): Segment => ({ kind: "line", to })),
          { kind: "close" },
        ]
  })
  if (points > outlinePoints || shapes.some((shape) => shape === undefined)) return undefined
  return shapes.flat() as Segment[]
}

export function straightOf(segments: readonly Segment[]): readonly [Point, Point] | undefined {
  const [head, line, ...rest] = segments
  if (head?.kind !== "move" || line?.kind !== "line" || rest.length > 0) return undefined
  return distance(head.to, line.to) > 0 ? [head.to, line.to] : undefined
}
