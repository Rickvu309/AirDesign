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

export function buttEnds(segments: readonly Segment[], by: number): readonly Segment[] {
  if (by <= 0) return segments
  const runs: Segment[][] = []
  for (const s of segments) {
    if (s.kind === "move" || runs.length === 0) runs.push([])
    runs.at(-1)!.push(s)
  }
  return runs.flatMap((run) => {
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

export function straightOf(segments: readonly Segment[]): readonly [Point, Point] | undefined {
  const [head, line, ...rest] = segments
  if (head?.kind !== "move" || line?.kind !== "line" || rest.length > 0) return undefined
  return distance(head.to, line.to) > 0 ? [head.to, line.to] : undefined
}
