import { pathSegments, segmentsPath, taperedPath, type PathSegment } from "@airdesign/doom"
import type { Paint, Param, ShapeDef, Stroke, Values } from "../shapes/index.js"

export type Spot = readonly [number, number]
export type Move = (x: number, y: number) => Spot

export const range = (min: number, value: number, max: number): Param => ({ kind: "number", min, max, default: value })
export const choice = (...values: string[]): Param => ({ kind: "choice", values, default: values[0]! })
export const flag = (on = false): Param => ({ kind: "flag", default: on })
export const seed = range(0, 7, 9999)
export const coat = choice("white", "tabby", "black", "calico")

const two = (n: number) => Math.round(n * 100) / 100

function mapped(segments: readonly PathSegment[], move: Move): string {
  const point = (p: { readonly x: number; readonly y: number }) => {
    const [x, y] = move(p.x, p.y)
    return { x: two(x), y: two(y) }
  }
  return segmentsPath(
    segments.map((s): PathSegment =>
      s.kind === "close"
        ? s
        : s.kind === "cubic"
          ? { kind: "cubic", c1: point(s.c1), c2: point(s.c2), to: point(s.to) }
          : { kind: s.kind, to: point(s.to) },
    ),
  )
}

export const moved = (d: string, move: Move) => mapped(pathSegments(d), move)

export const place =
  (x: number, y: number, scale = 1, degrees = 0, stretch = scale): Move =>
  (a, b) => {
    const t = (degrees * Math.PI) / 180,
      u = a * stretch,
      v = b * scale
    return [x + u * Math.cos(t) - v * Math.sin(t), y + u * Math.sin(t) + v * Math.cos(t)]
  }

export const mirror = (d: string) => moved(d, (x, y) => [-x, y])

export function taper(points: readonly Spot[], widest: number, start = 0.15, end = 0.1) {
  const n = points.length - 1
  return ribbon(
    points,
    points.map((_, i) => {
      const t = i / n
      return widest * (t < 0.35 ? start + ((1 - start) * t) / 0.35 : 1 - ((1 - end) * (t - 0.35)) / 0.65)
    }),
  )
}

export const ribbon = (points: readonly Spot[], widths: readonly number[]) =>
  mapped(taperedPath(points.map(([x, y], i) => ({ x, y, width: widths[i]! }))), (x, y) => [x, y])

export type Pen = {
  readonly random: (min?: number, max?: number) => number
  readonly fill: (name: string, d: string, paint?: Paint) => void
  readonly line: (name: string, d: string, width?: number, paint?: Paint) => void
  readonly body: (name: string, d: string, paint?: Paint, width?: number) => void
  readonly stroke: (name: string, points: readonly Spot[], widest: number, paint?: Paint) => void
}

export function creature(
  about: string,
  box: readonly [number, number],
  params: ShapeDef["params"],
  draw: (pen: Pen, values: Values) => void,
): ShapeDef {
  return {
    about,
    category: "creatures",
    box,
    params,
    draw(values) {
      const strokes: Stroke[] = []
      let state = Math.round(Number(values.seed ?? 7) * 977) + 3
      const random = (min = 0, max = 1) => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        return min + ((max - min) * state) / 4294967296
      }
      const fill = (name: string, d: string, paint: Paint = "ink") => {
        if (d) strokes.push({ name, d, fill: paint })
      }
      const line = (name: string, d: string, width = 0.8, paint: Paint = "ink") => {
        if (d) strokes.push({ name, d, stroke: paint, width })
      }
      const body = (name: string, d: string, paint: Paint = "paper", width = 2.2) => {
        if (paint === "tone" || paint === "shade") {
          strokes.push({ name, d, fill: "paper" }, { name, d, fill: paint }, { name, d, stroke: "ink", width })
        } else strokes.push({ name, d, fill: paint, stroke: "ink", width })
      }
      const stroke = (name: string, points: readonly Spot[], widest: number, paint: Paint = "ink") =>
        fill(name, taper(points, widest), paint)
      draw({ random, fill, line, body, stroke }, values)
      return strokes
    },
  }
}
