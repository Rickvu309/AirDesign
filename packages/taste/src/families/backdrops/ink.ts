import {
  type Bounds,
  type Flat,
  around,
  nowhere,
  overlap,
  type Point,
  type View,
  cameraOf,
  clipFrame,
  clipLine,
  clipNear,
  clipSegment,
  horizonOf,
  screenOf,
} from "./camera.js"
import { backdropFacts as f } from "./facts.js"
import type { Face, Mark, Paint, Time } from "./marks.js"
import type { Piece } from "./objects.js"
import { paintOrder } from "./order.js"

export type Ring = { readonly points: readonly Flat[]; readonly closed: boolean }
export type Inked = {
  readonly name: string
  readonly fill?: Paint
  readonly color?: string
  readonly gradient?: readonly [string, string]
  readonly opacity?: number
  readonly blur?: number
  readonly glow?: string
  readonly weight?: number
  readonly rings: readonly Ring[]
  readonly paths?: readonly string[]
}
type Shot = {
  readonly pieces: readonly Piece[]
  readonly view: View
  readonly light: Flat
  readonly time: Time
  readonly outdoor: boolean
  readonly lines: readonly number[]
}

const paints: readonly Paint[] = ["paper", "haze", "mist", "tone", "shade", "ink"]
const anchors = [f.nearDepth, f.midDepth, f.farDepth]
const depths = anchors.flatMap((depth, at) => [
  depth,
  Math.sqrt(depth * (anchors[at + 1] ?? (depth * depth) / anchors[at - 1]!)),
])
const hairline = depths.length
const thin = hairline - 2
const step = 2
const weightsOf = (view: View, lines: readonly number[]) => {
  const scale = Math.hypot(view.w, view.h) / f.reference
  return lines.flatMap((line, at) => {
    const next = lines[at + 1]
    return next === undefined ? [line * scale] : [line * scale, ((line + next) / 2) * scale]
  })
}

const bucketOf = (depth: number, fine?: true) => {
  const found = depths.findIndex((limit) => depth < limit)
  const bucket = found === -1 ? depths.length : found
  return Math.min(hairline, bucket + (fine === undefined ? 0 : step))
}

const near = (a: Flat, b: Flat) => Math.abs(a[0] - b[0]) < f.touch && Math.abs(a[1] - b[1]) < f.touch
const keyOf = (a: Flat, b: Flat) => {
  const [p, q] = [a, b].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
  return p! < q! ? `${p!}|${q!}` : `${q!}|${p!}`
}

const joined = (a: Bounds, b: Bounds): Bounds => ({
  left: Math.min(a.left, b.left),
  top: Math.min(a.top, b.top),
  right: Math.max(a.right, b.right),
  bottom: Math.max(a.bottom, b.bottom),
})

class Group {
  readonly fills = new Map<string, Ring[]>()
  readonly strokes = new Map<number, Ring[]>()
  readonly seen = new Set<string>()
  readonly names: string[] = []
  box: Bounds = nowhere

  grow(points: readonly Flat[]) {
    this.box = around(points, this.box)
  }

  meets(other: Group) {
    return overlap(this.box, other.box)
  }

  absorb(other: Group) {
    for (const [key, rings] of other.fills) this.fills.set(key, [...(this.fills.get(key) ?? []), ...rings])
    for (const [bucket, rings] of other.strokes)
      this.strokes.set(bucket, [...(this.strokes.get(bucket) ?? []), ...rings])
    for (const key of other.seen) this.seen.add(key)
    this.names.push(...other.names)
    this.box = joined(this.box, other.box)
  }

  fill(paint: Paint, ring: Ring, level: "0" | "1" | "2") {
    this.grow(ring.points)
    const key = `${level}|${paint}`
    this.fills.set(key, [...(this.fills.get(key) ?? []), ring])
  }

  stroke(bucket: number, a: Flat, b: Flat) {
    const key = keyOf(a, b)
    if (this.seen.has(key)) return
    this.seen.add(key)
    this.grow([a, b])
    const rings = this.strokes.get(bucket) ?? []
    const last = rings.at(-1)
    if (last !== undefined && near(last.points.at(-1)!, a))
      rings[rings.length - 1] = { points: [...last.points, b], closed: false }
    else rings.push({ points: [a, b], closed: false })
    this.strokes.set(bucket, rings)
  }
}

type Stroke = {
  readonly fine?: true | undefined
  readonly bucket?: number | undefined
  readonly pair?: number | undefined
}

const cutAt = (a: Point, b: Point, depth: number): Point => {
  const t = (depth - a[2]) / (b[2] - a[2])
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, depth]
}

function piecesOf(a: Point, b: Point, reach: number): readonly (readonly [Point, Point])[] {
  const [near, far] = a[2] <= b[2] ? [a, b] : [b, a]
  if (near[2] >= reach) return []
  const end = far[2] > reach ? cutAt(near, far, reach) : far
  const cuts = depths.filter((depth) => depth > near[2] && depth < end[2]).map((depth) => cutAt(near, end, depth))
  const stops = [near, ...cuts, end]
  return stops.slice(1).map((point, at) => [stops[at]!, point] as const)
}

function segment(group: Group, view: View, margin: number, a: Point, b: Point, { fine, bucket, pair }: Stroke = {}) {
  const kept = clipSegment(cameraOf(a, view), cameraOf(b, view))
  if (kept === undefined) return
  const reach = pair === undefined ? Infinity : (view.focal * pair) / f.mergeLimit
  for (const [from3, to3] of piecesOf(kept[0], kept[1], reach)) {
    const depth = (from3[2] + to3[2]) / 2
    const inside = (point: Point): Flat => {
      const [x, y] = screenOf(point, view)
      return [x - margin, y - margin]
    }
    const cut = clipLine(inside(from3), inside(to3), view.w - 2 * margin, view.h - 2 * margin)
    if (cut === undefined) continue
    const [from, to]: readonly Flat[] = cut.map(([x, y]): Flat => [x + margin, y + margin])
    if (Math.hypot(to![0] - from![0], to![1] - from![1]) < f.shortest) continue
    group.stroke(bucket ?? bucketOf(depth, fine), from!, to!)
  }
}

function ringBucket(mark: Face, depth: number) {
  const bucket = bucketOf(depth, mark.fine)
  if (mark.line === "thin") return Math.max(bucket, thin)
  if (mark.line !== "quiet") return bucket
  return bucket + step > hairline ? undefined : Math.max(bucket + step, thin)
}

function markInto(group: Group, mark: Mark, view: View, margin: number) {
  const { points } = mark
  if (mark.kind === "line") {
    for (let at = 1; at < points.length; at++)
      segment(group, view, margin, points[at - 1]!, points[at]!, { fine: mark.fine, pair: mark.pair })
    return
  }
  const seen = clipNear(points.map((point) => cameraOf(point, view)))
  const depth = seen.reduce((sum, [, , z]) => sum + z, 0) / Math.max(1, seen.length)
  if (seen.length >= f.triangle) {
    const flat = clipFrame(
      seen.map((point) => screenOf(point, view)),
      view.w,
      view.h,
    )
    if (flat.length >= f.triangle) {
      const ring = { points: flat, closed: true }
      const box = around(flat)
      const level = mark.cast === true ? "2" : mark.edges === "ring" ? "1" : "0"
      if (Math.max(box.right - box.left, box.bottom - box.top) >= f.speck) {
        if (mark.fill !== "paper" && mark.cast === undefined) group.fill("paper", ring, level)
        group.fill(mark.fill, ring, level)
      } else if (mark.edges === "ring") return
    }
  }
  const bucket = mark.edges === "ring" ? ringBucket(mark, depth) : undefined
  if (mark.edges === "each" || (mark.edges === "ring" && bucket !== undefined && seen.length >= f.triangle))
    points.forEach((point, at) =>
      segment(group, view, margin, point, points[(at + 1) % points.length]!, { fine: mark.fine, bucket }),
    )
}

function backdropOf({ view, time, outdoor }: Shot): readonly Inked[] {
  const frame: readonly Flat[] = [
    [0, 0],
    [view.w, 0],
    [view.w, view.h],
    [0, view.h],
  ]
  const paper: Inked = { name: "Paper", fill: "paper", rings: [{ points: frame, closed: true }] }
  if (!outdoor || time === "day") return [paper]
  const horizon = Math.max(0, Math.min(view.h, horizonOf(view)))
  const band = (top: number, bottom: number): readonly Flat[] => [
    [0, top],
    [view.w, top],
    [view.w, bottom],
    [0, bottom],
  ]
  const night = time === "night"
  const sky: Inked = {
    name: "Sky",
    fill: night ? "shade" : "tone",
    rings: [{ points: band(0, horizon), closed: true }],
  }
  const ground: Inked = { name: "Ground", fill: "tone", rings: [{ points: band(horizon, view.h), closed: true }] }
  return [paper, ...(horizon > 0 ? [sky] : []), ...(night && horizon < view.h ? [ground] : [])]
}

function layersOf(group: Group, weights: readonly number[]): readonly Inked[] {
  const name = group.names[0]!
  const layers: Inked[] = []
  for (const level of ["0", "1", "2"])
    for (const paint of paints)
      for (const [key, rings] of group.fills) {
        const [at, named] = key.split("|")
        if (at !== level || named !== paint) continue
        layers.push({ name: `${name} ${paint}`, fill: paint, rings })
      }
  for (const [bucket, weight] of weights.entries()) {
    const rings = group.strokes.get(bucket)
    if (rings !== undefined) layers.push({ name: `${name} ink`, weight, rings })
  }
  return layers
}

type Art = { readonly name: string; readonly layers: readonly Inked[] }
type Pending = { readonly box: Bounds; readonly group?: Group; readonly art?: Art }

const boxOfPaths = (paths: readonly string[]) => {
  const numbers = paths.flatMap((d) => d.match(/-?[\d.]{1,12}/g)?.map(Number) ?? [])
  return around(numbers.flatMap((value, at): Flat[] => (at % 2 === 0 ? [[value, numbers[at + 1] ?? value]] : [])))
}

export function mergedArt(arts: readonly Art[]): readonly Inked[] {
  const kinds = new Map<string, Inked[]>()
  for (const { name, layers } of arts) {
    const sign = layers
      .map((layer) => `${layer.name.slice(name.length)}|${layer.fill ?? ""}|${(layer.weight ?? 0).toFixed(1)}`)
      .join("/")
    const found = kinds.get(sign)
    kinds.set(
      sign,
      found === undefined
        ? [...layers]
        : found.map((layer, at) => ({ ...layer, paths: [...layer.paths!, ...layers[at]!.paths!] })),
    )
  }
  return [...kinds.values()].flat()
}

export function inkShot(shot: Shot): readonly Inked[] {
  const { view, light, time } = shot
  const weights = weightsOf(view, shot.lines)
  const margin = Math.max(...weights) / 2
  const layers: Inked[] = [...backdropOf(shot)]
  const pending: Pending[] = []
  const flush = () => {
    const groups = pending.flatMap(({ group }) => (group === undefined ? [] : [group]))
    const [first, ...rest] = groups
    if (first !== undefined) {
      for (const other of rest) first.absorb(other)
      layers.push(...layersOf(first, weights))
    }
    layers.push(...mergedArt(pending.flatMap(({ art }) => (art === undefined ? [] : [art]))))
    pending.length = 0
  }
  const add = (item: Pending) => {
    if (pending.some((each) => overlap(each.box, item.box))) flush()
    pending.push(item)
  }
  for (const piece of paintOrder(shot.pieces, view)) {
    for (const marks of piece.groups(view, light, time)) {
      const group = new Group()
      group.names.push(piece.name)
      for (const mark of marks) markInto(group, mark, view, margin)
      if (group.box === nowhere) continue
      add({ box: group.box, group })
    }
    const art = piece.art?.(view, light, time) ?? []
    if (art.length > 0)
      add({ box: boxOfPaths(art.flatMap(({ paths }) => paths ?? [])), art: { name: piece.name, layers: art } })
  }
  flush()
  return layers
}
