import * as doom from "@airdesign/doom"

import { cutPath } from "./svg-cut.js"
import { mapped } from "./svg-outline.js"
import {
  axisOf,
  cornersOf,
  type Gradient,
  inkAt,
  type Radial,
  radialAt,
  type Ramp,
  rampOf,
  type Rect,
  sameShade,
} from "./svg-paint.js"
import { spend, type SvgSheet, type Tag } from "./svg-sheet.js"
import { hexOf } from "./svg-values.js"
import type { Segment } from "./path-box.js"

export type Band = { readonly segments: readonly Segment[]; readonly color: doom.Color; readonly opacity: number }
export type Fade = { readonly bands: readonly Band[]; readonly deviation: number }

const fewest = 10
const mostBands = 16
const perStretch = 4
const softness = 0.5
const faint = 0.004
const unseen = 0.02
const looks = 12

type Step = { readonly from: number; readonly to: number; readonly color: doom.Color; readonly alpha: number }

function stepsOf(gradient: Gradient, theme: doom.Theme, ramp: Ramp, count: number, start: number, span: number) {
  const pairs = ramp.slice(1).map((to, i) => ({ from: ramp[i]!, to }))
  const turning = pairs.filter(({ from, to }) => to.at > from.at && !sameShade(from, to))
  const size = turning.reduce((sum, { from, to }) => sum + to.at - from.at, 0) / count
  const steps: Step[] = []
  const add = (step: Step) => {
    const last = steps.at(-1)
    if (last !== undefined && last.to === step.from && sameShade(last, step))
      steps[steps.length - 1] = { ...last, to: step.to }
    else steps.push(step)
  }
  for (const { from, to } of pairs) {
    if (to.at <= from.at) continue
    const parts = sameShade(from, to) ? 1 : Math.max(1, Math.round((to.at - from.at) / size))
    const wide = (to.at - from.at) / parts
    for (let i = 0; i < parts; i += 1) {
      const ink = inkAt(gradient, theme, start + (from.at + (i + 0.5) * wide) * span)
      const color = ink.color ?? hexOf(ink.channels)
      add({ from: from.at + i * wide, to: from.at + (i + 1) * wide, color, alpha: ink.alpha })
    }
  }
  return { steps, size: size * span }
}

function countOf({ stops }: Gradient, ramp: Ramp, span: number, uneven: number): number {
  const lengths = stops.slice(1).flatMap((stop, i) => {
    const long = stop.at - stops[i]!.at
    return long > 1e-3 && !sameShade(stop, stops[i]!) ? [long] : []
  })
  const turning = ramp
    .slice(1)
    .reduce((sum, stop, i) => sum + (sameShade(stop, ramp[i]!) ? 0 : stop.at - ramp[i]!.at), 0)
  const wanted = (perStretch * turning * span) / Math.min(...lengths, span)
  return Math.min(mostBands, Math.max(fewest, Math.ceil(wanted), Math.ceil(2 * uneven)))
}

const grown = ({ x, y, w, h }: Rect, by: number): Rect => ({ x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by })

const outlineOf = (points: readonly doom.Point[]): Segment[] => [
  ...points.map((to, i): Segment => ({ kind: i === 0 ? "move" : "line", to })),
  { kind: "close" },
]

function linearBands(gradient: Extract<Gradient, { kind: "linear" }>, theme: doom.Theme, tight: Rect) {
  const { along, unit } = axisOf(gradient, tight)
  const spots = cornersOf(tight).map(along)
  const [start, end] = [Math.min(...spots), Math.max(...spots)]
  const span = end - start
  const ramp = rampOf(gradient, theme, start, end)
  const { steps, size } = stepsOf(gradient, theme, ramp, countOf(gradient, ramp, span, 1), start, span)
  const deviation = softness * size * unit.length
  const past = 4 * deviation + 1
  const middle = { x: tight.x + tight.w / 2, y: tight.y + tight.h / 2 }
  const half = Math.hypot(tight.w, tight.h) / 2 + past
  const [ux, uy] = [unit.x, unit.y]
  const zero = along(middle)
  const spot = (t: number, side: number) => {
    const far = (t - zero) * unit.length
    return { x: middle.x + ux * far - uy * side, y: middle.y + uy * far + ux * side }
  }
  const bands = steps.map(({ from, to, color, alpha }) => {
    const [a, b] = [start + from * span, start + to * span]
    const near = from === 0 ? a - past / unit.length : a
    const far = to >= 1 - 1e-9 ? b + past / unit.length : b
    const segments = outlineOf([spot(near, -half), spot(far, -half), spot(far, half), spot(near, half)])
    return { segments, color, opacity: alpha }
  })
  return { bands, deviation }
}

function radialBands(gradient: Radial, theme: doom.Theme, tight: Rect) {
  const { matrix, center, focus, radius } = gradient
  const [a, b, c, d] = matrix
  const back = doom.invertMatrix(matrix)
  const [wide, narrow] = widths(a, b, c, d)
  const end = Math.max(1e-3, ...cornersOf(tight).map((p) => radialAt(gradient, doom.applyMatrix(back, p))))
  const ramp = rampOf(gradient, theme, 0, end)
  const { steps, size } = stepsOf(gradient, theme, ramp, countOf(gradient, ramp, end, wide / narrow), 0, end)
  const deviation = Math.min(softness * size * wide, 2 * softness * size * narrow) * radius
  const ring = (t: number): Segment[] => {
    const held = Math.min(1, (0.99 * radius) / Math.max(1e-9, Math.hypot(center.x - focus.x, center.y - focus.y)))
    const middle = {
      x: center.x - (center.x - focus.x) * held * (1 - t),
      y: center.y - (center.y - focus.y) * held * (1 - t),
    }
    const r = radius * t
    const circle = doom.pathSegments(doom.ellipsePath(2 * r, 2 * r))
    return mapped(mapped(circle, [1, 0, 0, 1, middle.x - r, middle.y - r]), matrix)
  }
  const around = outlineOf(cornersOf(grown(tight, 4 * deviation + 1)))
  const bands = steps.map(({ from, to, color, alpha }) => {
    const outer = to >= 1 - 1e-9 ? around : ring(to * end)
    return { segments: from === 0 ? outer : [...outer, ...ring(from * end)], color, opacity: alpha }
  })
  return { bands, deviation }
}

function widths(a: number, b: number, c: number, d: number): readonly [number, number] {
  const [half, off] = [(a * a + b * b + c * c + d * d) / 2, Math.abs(a * d - b * c)]
  const root = Math.sqrt(Math.max(0, half * half - off * off))
  const wide = Math.sqrt(half + root)
  return [wide, off / wide]
}

export function fadeOf(gradient: Gradient, theme: doom.Theme, tight: Rect, alpha: number): Fade {
  const { bands, deviation } =
    gradient.kind === "linear" ? linearBands(gradient, theme, tight) : radialBands(gradient, theme, tight)
  const shown = bands.map((band) => ({ ...band, opacity: Math.round(band.opacity * alpha * 1e4) / 1e4 }))
  return { bands: shown.filter(({ opacity }) => opacity >= faint), deviation }
}

export function glowsWithin(
  sheet: SvgSheet,
  tag: Tag,
  gradient: Gradient,
  segments: readonly Segment[],
  silhouette: string,
): boolean {
  if (gradient.kind === "linear") return false
  const back = doom.invertMatrix(gradient.matrix)
  const clear = (p: doom.Point) =>
    inkAt(gradient, sheet.theme, radialAt(gradient, doom.applyMatrix(back, p))).alpha <= unseen
  spend(sheet, tag, segments.length * looks * (600 + 5 * gradient.stops.length))
  if (!along(segments).every(clear)) return false
  const { x, y } = doom.applyMatrix(gradient.matrix, gradient.focus)
  return cutPath(sheet, tag, `M${x} ${y}h1v1h-1Z`, silhouette, { keep: "outside" }) === ""
}

function along(segments: readonly Segment[]): readonly doom.Point[] {
  let pen: doom.Point = { x: 0, y: 0 }
  let start = pen
  return segments.flatMap((s) => {
    const from = pen
    pen = s.kind === "close" ? start : s.to
    if (s.kind === "move") {
      start = pen
      return [pen]
    }
    const [c1, c2, to] = s.kind === "cubic" ? [s.c1, s.c2, s.to] : [from, pen, pen]
    return Array.from({ length: looks }, (_, i) => {
      const t = (i + 1) / looks
      const u = 1 - t
      const mix = (side: "x" | "y") =>
        u ** 3 * from[side] + 3 * u * u * t * c1[side] + 3 * u * t * t * c2[side] + t ** 3 * to[side]
      return { x: mix("x"), y: mix("y") }
    })
  })
}
