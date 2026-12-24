import * as doom from "@airdesign/doom"

import { type Art, over, pathGeometry } from "./svg-art.js"
import { guessing } from "./svg-cut.js"
import { mapped } from "./svg-outline.js"
import type { Rect } from "./svg-paint.js"
import type { SvgSheet } from "./svg-sheet.js"
import type { Segment } from "./path-box.js"

type Piece = { readonly art: Art; readonly segments: readonly Segment[]; readonly whole: boolean }
type Pack = { readonly paint: string; readonly joins: boolean; readonly pieces: Piece[]; size: number }

const largest = 30_000
const perPoint = 16
const chords = 8
const mostChords = 200
const mostCompared = 24

const sizeOf = (segments: readonly Segment[]) =>
  segments.reduce((sum, { kind }) => sum + (kind === "cubic" ? 3 : 1) * perPoint, 0)

const apart = (a: Rect, b: Rect) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y

function ringOf(segments: readonly Segment[]): readonly doom.Point[] | undefined {
  const [first, ...rest] = segments
  if (first?.kind !== "move" || rest.some(({ kind }) => kind === "move")) return undefined
  const points = [first.to]
  for (const s of rest) {
    if (s.kind === "close") continue
    const from = points.at(-1)!
    if (s.kind === "line") points.push(s.to)
    if (s.kind === "cubic")
      for (let i = 1; i <= chords; i += 1) {
        const t = i / chords
        const u = 1 - t
        const mix = (axis: "x" | "y") =>
          u ** 3 * from[axis] + 3 * u * u * t * s.c1[axis] + 3 * u * t * t * s.c2[axis] + t ** 3 * s.to[axis]
        points.push({ x: mix("x"), y: mix("y") })
      }
    if (points.length > mostChords) return undefined
  }
  return points.filter((p, i) => {
    const next = points[(i + 1) % points.length]!
    return Math.hypot(p.x - next.x, p.y - next.y) > 1e-3
  })
}

const side = (a: doom.Point, b: doom.Point, c: doom.Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)

function crosses(ring: readonly doom.Point[]): boolean {
  const at = (i: number) => ring[i % ring.length]!
  return ring.some((a, i) => {
    const b = at(i + 1)
    for (let j = i + 2; j < ring.length; j += 1) {
      if ((j + 1) % ring.length === i) continue
      const [c, d] = [at(j), at(j + 1)]
      if (side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0) return true
    }
    return false
  })
}

function reversed(segments: readonly Segment[]): readonly Segment[] {
  const drawn = segments.flatMap((s) => (s.kind === "close" ? [] : [s]))
  const back = drawn.slice(1).map((s, i): Segment => {
    const { to } = drawn[i]!
    return s.kind === "cubic" ? { kind: "cubic", c1: s.c2, c2: s.c1, to } : { kind: "line", to }
  })
  return [{ kind: "move", to: drawn.at(-1)!.to }, ...back.toReversed(), { kind: "close" }]
}

function outlineOf({ box, props }: Art): readonly Segment[] {
  const geometry = props?.geometry
  const { x, y, w, h } = box
  if (geometry?.kind === "path")
    return mapped(doom.pathSegments([geometry.d, ...(geometry.more ?? [])].join("")), [w, 0, 0, h, x, y])
  const round = typeof props?.radius === "number" ? props.radius : 0
  const d =
    geometry?.kind === "ellipse" ? doom.ellipsePath(w, h) : doom.roundedRectPath(w, h, [round, round, round, round])
  return mapped(doom.pathSegments(d), [1, 0, 0, 1, x, y])
}

const solid = (paints: readonly doom.Paint[] | undefined) => (paints ?? []).every(({ kind }) => kind === "solid")
const opaque = (paints: readonly doom.Paint[] | undefined) => (paints ?? []).every(({ opacity = 1 }) => opacity === 1)

function paintOf({ id, name, children, mask, opacity, props }: Art): string | undefined {
  if (id !== undefined || name !== undefined || children !== undefined || mask !== undefined) return undefined
  const { geometry, radius: _, fills, strokes, stroke, ...rest } = props ?? {}
  if (Object.keys(rest).length > 0 || !solid(fills) || !solid(strokes)) return undefined
  if (geometry?.kind === "rect" && strokes !== undefined) return undefined
  return JSON.stringify([opacity, fills, strokes, stroke])
}

function pieceOf(art: Art): Piece | undefined {
  const { geometry, fills } = art.props!
  const segments = outlineOf(art)
  const ring = fills === undefined ? undefined : ringOf(segments)
  if (ring === undefined || ring.length < 3 || crosses(ring)) {
    const evenodd = geometry?.kind === "path" && geometry.fillRule !== undefined
    return evenodd ? undefined : { art, segments, whole: false }
  }
  const area = ring.reduce((sum, p, i) => {
    const next = ring[(i + 1) % ring.length]!
    return sum + p.x * next.y - next.x * p.y
  }, 0)
  return { art, segments: area < 0 ? reversed(segments) : segments, whole: true }
}

function inkCrosses(a: Piece, b: Piece, crossing: ReturnType<typeof guessing>): boolean {
  if (a.art.props?.strokes !== undefined || a.segments.length + b.segments.length > mostChords) return true
  return crossing(doom.segmentsPath(a.segments), doom.segmentsPath(b.segments))
}

function fits(pack: Pack, piece: Piece): boolean {
  if (pack.size + sizeOf(piece.segments) > largest) return false
  const lines = piece.art.props?.fills === undefined
  const near = pack.pieces.filter(({ art }) => !apart(art.ink, piece.art.ink))
  const touching = near.filter((other) => !(pack.joins && (lines || (piece.whole && other.whole))))
  const crossing = guessing()
  return touching.length <= mostCompared && !touching.some((other) => inkCrosses(other, piece, crossing))
}

function joined(sheet: SvgSheet, { pieces }: Pack): Art {
  const [first, ...more] = pieces
  if (more.length === 0) return first!.art
  const box = pieces.map(({ art }) => art.box).reduce(over)
  const { radius: _, ...props } = first!.art.props!
  const segments = pieces.flatMap((piece) => piece.segments)
  return {
    ...first!.art,
    box,
    ink: pieces.map(({ art }) => art.ink).reduce(over),
    props: { ...props, geometry: pathGeometry(sheet, sheet.root, segments, box) },
  }
}

export function packed(sheet: SvgSheet, arts: readonly Art[]): readonly Art[] {
  const out: (Art | Pack)[] = []
  for (const art of arts) {
    if (art.children !== undefined) {
      out.push({ ...art, children: packed(sheet, art.children) })
      continue
    }
    const paint = paintOf(art)
    const piece = paint === undefined ? undefined : pieceOf(art)
    if (paint === undefined || piece === undefined) {
      out.push(art)
      continue
    }
    const last = out.at(-1)
    if (last !== undefined && "pieces" in last && last.paint === paint && fits(last, piece)) {
      last.pieces.push(piece)
      last.size += sizeOf(piece.segments)
      continue
    }
    const { fills, strokes } = art.props!
    const joins =
      art.opacity === 1 && (fills === undefined || strokes === undefined) && opaque(fills) && opaque(strokes)
    out.push({ paint, joins, pieces: [piece], size: sizeOf(piece.segments) })
  }
  return out.map((each) => ("pieces" in each ? joined(sheet, each) : each))
}
