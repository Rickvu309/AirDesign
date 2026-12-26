import * as doom from "@airdesign/doom"

import { nearLight } from "./svg-far-light.js"
import { fadeOf, type Fade } from "./svg-flat.js"
import type { SvgSheet } from "./svg-sheet.js"
import { hexOf, type Ink } from "./svg-values.js"

export type Rect = {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}
type Stop = Ink & { readonly at: number }
export type Gradient = {
  readonly matrix: doom.Matrix
  readonly spread: string
  readonly stops: readonly Stop[]
} & (
  | {
      readonly kind: "linear"
      readonly from: doom.Point
      readonly to: doom.Point
    }
  | {
      readonly kind: "radial"
      readonly center: doom.Point
      readonly focus: doom.Point
      readonly radius: number
    }
)
type Shade = { readonly at: number; readonly color: doom.Color; readonly alpha: number }
export type Ramp = readonly Shade[]
type Place = Pick<Extract<doom.Paint, { kind: "gradient" }>, "center" | "radius">
export type Radial = Extract<Gradient, { kind: "radial" }>
export type Painted = {
  readonly paint: doom.Paint | undefined
  readonly box?: Rect
  readonly fade?: Fade
  readonly lost: readonly string[]
}

const most = 16
export const furthestCenter = 10
const widestRadius = 100
const rings = 12
const spokes = 24
const farthest = 100_000

const lostCenter = "a tilted or off-focus radial gradient is averaged into level rings around its centre"
const lostFade = "the fade is drawn as soft, blurred bands that look like the gradient"
const lostDashes = "a dashed stroke has one even opacity in place of a fade"
const lostRepeat = "the repeating gradient holds more than 16 colours, so it is sampled at 16"

const folded = (spread: string, t: number) => {
  if (spread === "repeat") return t - Math.floor(t)
  if (spread !== "reflect") return Math.min(1, Math.max(0, t))
  const turn = t - 2 * Math.floor(t / 2)
  return turn > 1 ? 2 - turn : turn
}

export function inkAt({ stops, spread }: Gradient, theme: doom.Theme, at: number) {
  const t = folded(spread, at)
  const after = stops.findIndex((stop) => stop.at > t)
  const next = stops[after === -1 ? stops.length - 1 : after]!
  const last = after === -1 ? next : (stops[after - 1] ?? next)
  const share = next.at > last.at ? (t - last.at) / (next.at - last.at) : 0
  const mixed = (from: number, to: number) => from + (to - from) * share
  const [a, b] = [last, next].map((stop) => doom.channels(doom.resolveColor(stop.color, theme))) as [doom.Rgb, doom.Rgb]
  return {
    channels: a.map((part, i) => mixed(part, b[i]!)),
    color: share === 0 || doom.sameColor(last.color, next.color) ? last.color : undefined,
    alpha: mixed(last.alpha, next.alpha),
  }
}

export const sameShade = (a: Omit<Shade, "at">, b: Omit<Shade, "at">) =>
  a.alpha === b.alpha && doom.sameColor(a.color, b.color)

export function rampOf(gradient: Gradient, theme: doom.Theme, from: number, to: number): Ramp {
  const { stops, spread } = gradient
  const shade = (at: number, t: number): Shade => {
    const ink = inkAt(gradient, theme, t)
    return { at, color: ink.color ?? hexOf(ink.channels), alpha: ink.alpha }
  }
  const span = to - from
  const whole = [{ ...stops[0]!, at: 0 }, ...stops, { ...stops.at(-1)!, at: 1 }]
  const knots: Shade[] = []
  if (spread === "pad") knots.push(...stops)
  else
    for (let turn = Math.floor(from); turn < to && knots.length < 1_000; turn += 1) {
      const back = spread === "reflect" && turn % 2 !== 0
      for (const stop of back ? whole.toReversed() : whole)
        knots.push({ ...stop, at: turn + (back ? 1 - stop.at : stop.at) })
    }
  const nudge = span * 1e-6
  const inside = knots
    .filter(({ at }) => at >= from - nudge && at <= to + nudge)
    .map((stop) => ({ ...stop, at: Math.min(1, Math.max(0, (stop.at - from) / span)) }))
  const ramp = [
    ...((inside[0]?.at ?? 1) > 1e-6 ? [shade(0, from + nudge)] : []),
    ...inside,
    ...((inside.at(-1)?.at ?? 0) < 1 - 1e-6 ? [shade(1, to - nudge)] : []),
  ].filter(
    (stop, i, all) =>
      i === 0 || i === all.length - 1 || !(sameShade(stop, all[i - 1]!) && sameShade(stop, all[i + 1]!)),
  )
  if (ramp.length > most)
    return Array.from({ length: most }, (_, i) =>
      shade(i / (most - 1), from + nudge + ((span - 2 * nudge) * i) / (most - 1)),
    )
  const turning = (stop: Shade, next: Shade | undefined) =>
    next !== undefined && next.at > stop.at && next.alpha !== stop.alpha && !doom.sameColor(next.color, stop.color)
  const turns = ramp.filter((stop, i) => turning(stop, ramp[i + 1])).length
  const parts = turns === 0 ? 1 : Math.min(8, 1 + Math.floor((most - ramp.length) / turns))
  return ramp.flatMap((stop, i) => {
    const next = ramp[i + 1]
    if (!turning(stop, next)) return [stop]
    const between = Array.from({ length: parts - 1 }, (_, k) => {
      const at = stop.at + ((next!.at - stop.at) * (k + 1)) / parts
      return shade(at, from + at * span)
    })
    return [stop, ...between]
  })
}

export function radialAt({ center, focus, radius }: Radial, p: doom.Point) {
  const e = { x: center.x - focus.x, y: center.y - focus.y }
  const off = Math.hypot(e.x, e.y)
  const held = off > radius * 0.99 ? (radius * 0.99) / off : 1
  const [ex, ey] = [e.x * held, e.y * held]
  const v = { x: p.x - center.x + ex, y: p.y - center.y + ey }
  const a = ex * ex + ey * ey - radius * radius
  const b = v.x * ex + v.y * ey
  return (b - Math.sqrt(Math.max(0, b * b - a * (v.x * v.x + v.y * v.y)))) / a
}

function radialPaint(
  gradient: Radial,
  theme: doom.Theme,
  { x, y, w, h }: Rect,
  points: readonly doom.Point[],
  boxed: boolean,
): { readonly ramp: Ramp; readonly place: Place; readonly box: Rect; readonly exact: boolean } {
  const { matrix, center, focus, radius, spread } = gradient
  const [a, b, c, d] = matrix
  const back = doom.invertMatrix(matrix)
  const middle = doom.applyMatrix(matrix, focus)
  const across = Math.hypot(a, c) * radius
  const down = Math.hypot(b, d) * radius
  const level = Math.abs(a * b + c * d) * radius * radius < 1e-3 * across * down
  const centered = Math.hypot(center.x - focus.x, center.y - focus.y) < 1e-3 * radius
  const furthest = points.reduce((far, p) => Math.max(far, radialAt(gradient, doom.applyMatrix(back, p))), 1e-3)
  const exact = centered && level
  const [wide, tall] = [Math.max(w, 1e-6), Math.max(h, 1e-6)]
  const wanted = spread === "pad" ? (exact ? 1 : Math.min(1, furthest)) : furthest
  const holds = Math.max(
    Math.max(middle.x - x, x + w - middle.x) / across,
    Math.max(middle.y - y, y + h - middle.y) / down,
  )
  const to = boxed ? holds : Math.min(wanted, (widestRadius * wide) / across, (widestRadius * tall) / down)
  const box = { x: middle.x - across * to, y: middle.y - down * to, w: 2 * across * to, h: 2 * down * to }
  const spot = (value: number) => Math.min(furthestCenter, Math.max(-furthestCenter, value))
  const share = (value: number) => Math.round(value * 1e5) / 1e5
  const place = {
    center: { x: share(spot((middle.x - x) / wide)), y: share(spot((middle.y - y) / tall)) },
    radius: {
      x: Math.max(1e-3, share((across * to) / wide)),
      y: Math.max(1e-3, share((down * to) / tall)),
    },
  }
  if (exact) return { ramp: rampOf(gradient, theme, 0, to), place, box, exact: true }
  const ramp = Array.from({ length: rings }, (_, i) => {
    const s = i / (rings - 1)
    const spots = Array.from({ length: spokes }, (_, k) => (2 * Math.PI * k) / spokes).map((turn) => ({
      x: middle.x + across * to * s * Math.cos(turn),
      y: middle.y + down * to * s * Math.sin(turn),
    }))
    const shown = spots.filter((p) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h)
    const inks = (shown.length > 0 ? shown : spots).map((p) =>
      inkAt(gradient, theme, radialAt(gradient, doom.applyMatrix(back, p))),
    )
    const mean = (part: (ink: (typeof inks)[number]) => number) =>
      inks.reduce((sum, ink) => sum + part(ink), 0) / inks.length
    return {
      at: s,
      color: hexOf([0, 1, 2].map((i) => mean((ink) => ink.channels[i]!))),
      alpha: mean((ink) => ink.alpha),
    }
  })
  return { ramp, place, box, exact: false }
}

export const cornersOf = ({ x, y, w, h }: Rect): readonly doom.Point[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
]

export function axisOf(
  { matrix, from, to }: Extract<Gradient, { kind: "linear" }>,
  { x, y, w, h }: Rect,
): {
  readonly along: (at: doom.Point) => number
  readonly slope: doom.Point
  readonly unit: doom.Point & { readonly length: number }
} {
  const run = { x: to.x - from.x, y: to.y - from.y }
  const back = doom.invertMatrix(matrix)
  const along = (at: doom.Point) => {
    const p = doom.applyMatrix(back, at)
    return ((p.x - from.x) * run.x + (p.y - from.y) * run.y) / (run.x ** 2 + run.y ** 2)
  }
  const middle = along({ x: x + w / 2, y: y + h / 2 })
  const slope = {
    x: along({ x: x + w / 2 + 1, y: y + h / 2 }) - middle,
    y: along({ x: x + w / 2, y: y + h / 2 + 1 }) - middle,
  }
  const steep = Math.hypot(slope.x, slope.y)
  return { along, slope, unit: { x: slope.x / steep, y: slope.y / steep, length: 1 / steep } }
}

function linearPaint(
  gradient: Extract<Gradient, { kind: "linear" }>,
  theme: doom.Theme,
  { x, y, w, h }: Rect,
  stroked: boolean,
) {
  const { along, slope } = axisOf(gradient, { x, y, w, h })
  const middle = along({ x: x + w / 2, y: y + h / 2 })
  const lean = stroked ? { x: slope.x * w, y: slope.y * h } : slope
  const turn = Math.atan2(lean.y, lean.x)
  const steep = Math.hypot(lean.x, lean.y)
  const half = (steep * (stroked ? 1 : Math.abs(w * Math.cos(turn)) + Math.abs(h * Math.sin(turn)))) / 2
  return {
    ramp: rampOf(gradient, theme, middle - half, middle + half),
    angle: Math.round((turn * 180 * 1e4) / Math.PI) / 1e4,
  }
}

const rounded = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits

export function gradientPaint(
  drawn: Gradient,
  { theme, fades: fieldsRead }: Pick<SvgSheet, "theme" | "fades">,
  tight: Rect,
  points: readonly doom.Point[],
  alpha: number,
  stroked: boolean,
  dashed: boolean,
): Painted {
  const near = fieldsRead && drawn.kind === "radial" ? nearLight(drawn, tight) : drawn
  const gradient = near ?? drawn
  const exactFades = fieldsRead && near !== undefined
  const [a, b, c, d] = gradient.matrix
  const flat = Math.abs(a * d - b * c) < 1e-12
  const last = gradient.stops.at(-1)!
  const solid = (color: doom.Color, opacity: number): doom.Paint | undefined =>
    opacity < 0.002 ? undefined : { kind: "solid", color, ...(opacity < 0.998 ? { opacity } : {}) }
  const none =
    gradient.kind === "linear"
      ? gradient.from.x === gradient.to.x && gradient.from.y === gradient.to.y
      : gradient.radius <= 0
  if (flat || none || gradient.stops.length === 1) return { paint: solid(last.color, last.alpha * alpha), lost: [] }
  const made =
    gradient.kind === "linear"
      ? { ...linearPaint(gradient, theme, tight, stroked), place: {}, box: tight, exact: true }
      : { angle: 0, ...radialPaint(gradient, theme, tight, points, !exactFades) }
  const { ramp, place, exact } = made
  const even = ramp.every((stop) => Math.abs(stop.alpha - ramp[0]!.alpha) < 1e-3)
  const shown = rounded((even ? ramp[0]!.alpha : 1) * alpha, 4)
  if (shown < 0.002 || ramp.every((stop) => stop.alpha === 0)) return { paint: undefined, lost: [] }
  const plain = even && ramp.every((stop) => doom.sameColor(stop.color, ramp[0]!.color))
  if (plain) return { paint: solid(ramp[0]!.color, shown), lost: [] }
  const fades = !exactFades && !even
  const huge = Math.max(made.box.w, made.box.h) > farthest
  const lost = [
    ...(exact || fades ? [] : [lostCenter]),
    ...(ramp.length === most && gradient.spread !== "pad" ? [lostRepeat] : []),
    ...(fades ? [dashed ? lostDashes : lostFade] : []),
  ]
  const mean = ramp.reduce((sum, stop) => sum + stop.alpha, 0) / ramp.length
  const opacity = fades ? rounded(mean * alpha, 4) : shown
  const paint: doom.Paint = {
    kind: "gradient",
    shape: gradient.kind,
    angle: made.angle,
    ...(exactFades ? place : {}),
    stops: ramp.map((stop) => ({
      at: rounded(stop.at, 5),
      color: stop.color,
      ...(!exactFades || even || stop.alpha > 0.998 ? {} : { opacity: rounded(stop.alpha, 4) }),
    })),
    ...(opacity < 0.998 ? { opacity } : {}),
  }
  if (fades && !dashed) return { paint, fade: fadeOf(gradient, theme, tight, alpha), lost }
  if (exactFades || gradient.kind === "linear" || dashed || huge || alike(made.box, tight)) return { paint, lost }
  return { paint, box: made.box, lost }
}

const alike = (box: Rect, tight: Rect) =>
  (["x", "y", "w", "h"] as const).every((side) => Math.abs(box[side] - tight[side]) < 0.01 * Math.max(tight.w, tight.h))
