import { counts } from "../../tree/index.js"
import type { Flat } from "./camera.js"
import type { Measure } from "./studio-measure.js"

const shape = counts({ arm: 0.62, arcSteps: 24, least: 1e-6, tip: 0.18, pushes: 32 })

export type Reach = { readonly offset: number; readonly gap: number; readonly over: number; readonly edge: number }
export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Stroke = { readonly from: Flat; readonly to: Flat; readonly start: boolean; readonly end: boolean }
export type Marked = {
  readonly text: string
  readonly label: Box
  readonly away: Flat
  readonly strokes: readonly Stroke[]
  readonly arc?: readonly Flat[]
  readonly arcBox?: Box
}

const add = (a: Flat, b: Flat, k = 1): Flat => [a[0] + b[0] * k, a[1] + b[1] * k]
const unit = ([x, y]: Flat, fallback: Flat): Flat => {
  const size = Math.hypot(x, y)
  return size < shape.least ? fallback : [x / size, y / size]
}
const across = ([x, y]: Flat, [w, h]: readonly [number, number]) => (Math.abs(x) * w + Math.abs(y) * h) / 2
const boxAround = (points: readonly Flat[], edge: number): Box => {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)]
  const [x, y] = [Math.min(...xs) - edge, Math.min(...ys) - edge]
  return { x, y, w: Math.max(...xs) + edge - x, h: Math.max(...ys) + edge - y }
}
const boxAt = (centre: Flat, w: number, h: number): Box => ({ x: centre[0] - w / 2, y: centre[1] - h / 2, w, h })

function length(
  [a, b]: readonly Flat[],
  measure: Measure,
  centre: Flat,
  size: readonly [number, number],
  reach: Reach,
  scale: number,
): Marked {
  const along = unit([b![0] - a![0], b![1] - a![1]], [1, 0])
  let normal: Flat = [-along[1], along[0]]
  const middle: Flat = [(a![0] + b![0]) / 2, (a![1] + b![1]) / 2]
  if ((middle[0] - centre[0]) * normal[0] + (middle[1] - centre[1]) * normal[1] < 0) normal = [-normal[0], -normal[1]]
  const offset = measure.offset === undefined ? reach.offset : measure.offset * scale
  const [from, to] = [add(a!, normal, offset), add(b!, normal, offset)]
  const side = offset < 0 ? -1 : 1
  const extension = (start: Flat, end: Flat): Stroke => ({
    from: add(start, normal, reach.gap * side),
    to: add(end, normal, reach.over * side),
    start: false,
    end: false,
  })
  const at = add([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], normal, (reach.gap + across(normal, size)) * side)
  return {
    text: measure.text,
    label: boxAt(at, ...size),
    away: side < 0 ? [-normal[0], -normal[1]] : normal,
    strokes: [
      ...(Math.abs(offset) > reach.gap ? [extension(a!, from), extension(b!, to)] : []),
      { from, to, start: true, end: true },
    ],
  }
}

function angle(
  [vertex, a, b]: readonly Flat[],
  measure: Measure,
  size: readonly [number, number],
  reach: Reach,
  scale: number,
): Marked {
  const [da, db] = [
    unit([a![0] - vertex![0], a![1] - vertex![1]], [1, 0]),
    unit([b![0] - vertex![0], b![1] - vertex![1]], [0, -1]),
  ]
  const shortest = Math.min(
    Math.hypot(a![0] - vertex![0], a![1] - vertex![1]),
    Math.hypot(b![0] - vertex![0], b![1] - vertex![1]),
  )
  const radius =
    measure.offset === undefined ? Math.max(reach.offset, shortest * shape.arm) : Math.abs(measure.offset * scale)
  const start = Math.atan2(da[1], da[0])
  let turn = Math.atan2(db[1], db[0]) - start
  while (turn > Math.PI) turn -= Math.PI + Math.PI
  while (turn < -Math.PI) turn += Math.PI + Math.PI
  const arc = Array.from({ length: shape.arcSteps + 1 }, (_, step): Flat => {
    const t = start + (turn * step) / shape.arcSteps
    return [vertex![0] + radius * Math.cos(t), vertex![1] + radius * Math.sin(t)]
  })
  const tip = Math.min(shape.tip, Math.abs(turn) * shape.tip)
  const point = (t: number): Flat => [vertex![0] + radius * Math.cos(t), vertex![1] + radius * Math.sin(t)]
  const middle = unit([Math.cos(start + turn / 2), Math.sin(start + turn / 2)], [1, 0])
  const arm = (direction: Flat): Stroke => ({
    from: add(vertex!, direction, reach.gap),
    to: add(vertex!, direction, radius + reach.over),
    start: false,
    end: false,
  })
  return {
    text: measure.text,
    label: boxAt(add(vertex!, middle, radius + reach.gap + across(middle, size)), ...size),
    away: middle,
    arc,
    arcBox: boxAround(arc, reach.edge),
    strokes: [
      arm(da),
      arm(db),
      { from: point(start + turn * tip), to: point(start), start: false, end: true },
      { from: point(start + turn * (1 - tip)), to: point(start + turn), start: false, end: true },
    ],
  }
}

export function markOut(
  measures: readonly Measure[],
  place: (point: Flat) => Flat,
  centre: Flat,
  sizes: readonly (readonly [number, number])[],
  reach: Reach,
): readonly Marked[] {
  const [zero, one] = [place([0, 0]), place([1, 0])]
  const scale = one[0] - zero[0]
  const middle = place(centre)
  return measures.map((measure, at) => {
    const points = measure.points.map(place)
    return measure.angle
      ? angle(points, measure, sizes[at]!, reach, scale)
      : length(points, measure, middle, sizes[at]!, reach, scale)
  })
}

export function extremes(marks: readonly Marked[]): readonly Flat[] {
  return marks.flatMap(({ label, strokes, arc }) => [
    [label.x, label.y] as const,
    [label.x + label.w, label.y + label.h] as const,
    ...strokes.flatMap(({ from, to }) => [from, to]),
    ...(arc ?? []),
  ])
}

const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

const holds = (outer: Box, box: Box) =>
  box.x >= outer.x && box.y >= outer.y && box.x + box.w <= outer.x + outer.w && box.y + box.h <= outer.y + outer.h

export function inside(
  marks: readonly Marked[],
  room: { readonly w: number; readonly h: number },
  picture: Box,
  margin: number,
  step: number,
): readonly Marked[] {
  const kept: Box[] = []
  const clamp = (box: Box): Box => ({
    ...box,
    x: Math.min(Math.max(0, box.x), room.w - box.w),
    y: Math.min(Math.max(0, box.y), room.h - box.h),
  })
  const covers = [picture, ...marks.flatMap(({ arcBox }) => (arcBox === undefined ? [] : [arcBox]))]
  const free = (placed: Box) => {
    const box = { x: placed.x - margin, y: placed.y - margin, w: placed.w + margin * 2, h: placed.h + margin * 2 }
    return covers.every((cover) => holds(cover, box) || !meets(cover, box)) && !kept.some((other) => meets(other, box))
  }
  return marks.map((mark) => {
    const toward = (along: Flat, k: number) =>
      clamp({ ...mark.label, x: mark.label.x + along[0] * step * k, y: mark.label.y + along[1] * step * k })
    const tries = Array.from({ length: shape.pushes + 1 }, (_, k) => [
      toward(mark.away, k),
      toward([-mark.away[0], -mark.away[1]], k),
      toward([-mark.away[1], mark.away[0]], k),
      toward([mark.away[1], -mark.away[0]], k),
    ]).flat()
    const label = tries.find(free) ?? clamp(mark.label)
    kept.push(label)
    return { ...mark, label }
  })
}
