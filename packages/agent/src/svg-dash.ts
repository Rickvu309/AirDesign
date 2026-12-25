import type * as doom from "@airdesign/doom"

import type { Segment } from "./path-box.js"
import { spend, type SvgSheet, type Tag } from "./svg-sheet.js"
import { lengthOf } from "./svg-values.js"

type Cubic = readonly [doom.Point, doom.Point, doom.Point, doom.Point]
type Curve = { readonly points: Cubic; readonly straight: boolean; readonly ends: readonly number[] }
type Line = {
  readonly segments: readonly Segment[]
  readonly curves: readonly Curve[]
  readonly closed: boolean
  readonly length: number
}
type Span = readonly [from: number, to: number]
type Dashed = { readonly dash: doom.StrokeStyle["dash"]; readonly drawn?: readonly Segment[] }

const mostDrawn = 2
const unseen = 1e-3
const longest = 1e9
const samples = 32
const between = (a: doom.Point, b: doom.Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const apart = (a: doom.Point, b: doom.Point) => Math.hypot(b.x - a.x, b.y - a.y)

function halves([a, b, c, d]: Cubic, t: number): readonly [Cubic, Cubic] {
  const [ab, bc, cd] = [between(a, b, t), between(b, c, t), between(c, d, t)]
  const [abc, bcd] = [between(ab, bc, t), between(bc, cd, t)]
  const middle = between(abc, bcd, t)
  return [
    [a, ab, abc, middle],
    [middle, bcd, cd, d],
  ]
}

function curveOf(points: Cubic, straight: boolean): Curve {
  if (straight) return { points, straight, ends: [apart(points[0], points[3])] }
  const ends: number[] = []
  let pen = points[0]
  for (let i = 1; i <= samples; i += 1) {
    const next = halves(points, i / samples)[0][3]
    ends.push((ends.at(-1) ?? 0) + apart(pen, next))
    pen = next
  }
  return { points, straight, ends }
}

function linesOf(segments: readonly Segment[]): readonly Line[] {
  const lines: Line[] = []
  let [held, curves]: [Segment[], Curve[]] = [[], []]
  let [start, pen] = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ]
  const end = () => {
    const length = curves.reduce((sum, { ends }) => sum + ends.at(-1)!, 0)
    if (length > 0) lines.push({ segments: held, curves, closed: held.at(-1)?.kind === "close", length })
  }
  for (const segment of segments) {
    if (segment.kind === "move" || held.at(-1)?.kind === "close") {
      end()
      ;[held, curves] = [[], []]
      if (segment.kind === "move") start = segment.to
      else held.push({ kind: "move", to: start })
      pen = start
    }
    held.push(segment)
    if (segment.kind === "move") continue
    const to = segment.kind === "close" ? start : segment.to
    const curve =
      segment.kind === "cubic"
        ? curveOf([pen, segment.c1, segment.c2, to], false)
        : curveOf([pen, between(pen, to, 1 / 3), between(pen, to, 2 / 3), to], true)
    if (curve.ends.at(-1)! > 0) curves.push(curve)
    pen = to
  }
  end()
  return lines
}

function shareAt({ ends, straight }: Curve, length: number): number {
  const whole = ends.at(-1)!
  if (length <= 0) return 0
  if (length >= whole) return 1
  if (straight) return length / whole
  const at = ends.findIndex((end) => end >= length)
  const before = ends[at - 1] ?? 0
  return (at + (length - before) / (ends[at]! - before)) / samples
}

function pieceOf({ curves }: Line, [from, to]: Span): Segment[] {
  const piece: Segment[] = []
  let passed = 0
  for (const curve of curves) {
    const [first, last] = [shareAt(curve, from - passed), shareAt(curve, to - passed)]
    passed += curve.ends.at(-1)!
    if (first >= 1 || last <= 0) continue
    const [a, b, c, d] = halves(halves(curve.points, last)[0], first / last)[1]
    if (piece.length === 0) piece.push({ kind: "move", to: a })
    piece.push(curve.straight ? { kind: "line", to: d } : { kind: "cubic", c1: b, c2: c, to: d })
  }
  return piece
}

function spansOf(length: number, steps: readonly number[], offset: number, dot: number): readonly Span[] | undefined {
  const period = steps.reduce((sum, step) => sum + step, 0)
  const spans: Span[] = []
  let at = -(((offset % period) + period) % period)
  for (let i = 0; at < length; i += 1) {
    const step = steps[i % steps.length]!
    const long = Math.max(step, dot)
    const [from, reach] = [Math.max(0, at), at + long]
    const to = reach > length * (1 - unseen) ? length : reach
    at += step
    if (i % 2 === 1 || to <= from || to - from < Math.min(length * unseen, long / 2)) continue
    const last = spans.at(-1)
    if (last !== undefined && from <= last[1]) spans[spans.length - 1] = [last[0], Math.max(last[1], to)]
    else spans.push([from, to])
    if (spans.length > mostDrawn + 1) return undefined
  }
  return spans
}

function drawnOf(line: Line, spans: readonly Span[]): readonly Segment[] | undefined {
  const [first, last] = [spans[0], spans.at(-1)]
  if (first === undefined || last === undefined) return []
  if (first[0] === 0 && first[1] === line.length) return line.segments
  const meets = line.closed && spans.length > 1 && first[0] === 0 && last[1] === line.length
  if (spans.length - (meets ? 1 : 0) > mostDrawn) return undefined
  const pieces = spans.map((span) => pieceOf(line, span))
  if (!meets) return pieces.flat()
  const [start = [], ...rest] = pieces
  return [...rest.flat(), ...start.slice(1)]
}

export function dashedStroke(
  sheet: SvgSheet,
  tag: Tag,
  look: Tag["look"],
  width: number,
  segments: readonly Segment[],
): Dashed {
  const whole = Math.hypot(sheet.area.w, sheet.area.h) / Math.SQRT2
  const size = (raw: string) => Math.max(-longest, Math.min(longest, lengthOf(raw, whole, 0) ?? Number.parseFloat(raw)))
  const listed = (look["stroke-dasharray"] ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(size)
  if (!listed.some((step) => step > 0) || !listed.every((step) => step >= 0)) return { dash: "solid" }
  const steps = listed.length % 2 === 1 ? [...listed, ...listed] : listed
  if (!steps.some((step, i) => i % 2 === 1 && step > 0)) return { dash: "solid" }
  spend(sheet, tag, 2_000 * segments.length)
  const lines = linesOf(segments)
  const total = lines.reduce((sum, { length }) => sum + length, 0)
  const written = size(tag.look.pathLength ?? "")
  const scale = written > 0 ? total / written : 1
  const scaled = steps.map((step) => step * scale)
  const period = scaled.reduce((sum, step) => sum + step, 0)
  const pattern: Dashed = { dash: scaled[0]! <= width * 1.2 ? "dot" : "dash" }
  const flat = (look["stroke-linecap"] ?? "butt") === "butt"
  if (flat && !steps.some((step, i) => i % 2 === 0 && step > 0)) return { dash: "solid", drawn: [] }
  if (!Number.isFinite(period) || lines.some(({ length }) => length > (mostDrawn + 1) * period)) return pattern
  const drawn: Segment[] = []
  let cut = false
  const offset = size(look["stroke-dashoffset"] ?? "0") * scale || 0
  for (const line of lines) {
    spend(sheet, tag, 1_000 * steps.length)
    const spans = spansOf(line.length, scaled, offset, flat ? 0 : width / 100)
    const pieces = spans && drawnOf(line, spans)
    if (pieces === undefined) return pattern
    cut ||= pieces !== line.segments
    for (const piece of pieces) drawn.push(piece)
  }
  return { dash: "solid", ...(cut ? { drawn } : {}) }
}
