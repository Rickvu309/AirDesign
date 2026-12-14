import { counts, quote } from "../../tree/index.js"
import type { Point, View } from "./camera.js"
import { type Cut, gone, kept } from "./studio-section.js"
import { figureFacts } from "./facts.js"
import { fail, isRecord } from "./scene-read.js"
import { partAt } from "./studio-anchors.js"

const route = counts({
  stride: 19,
  corners: 3,
  vertex: 6,
  id: 18,
  most: 32,
  thinness: 60,
  figure: 80,
  near: 0.25,
  edgeOn: 0.05,
  steps: 10,
})

export const isRouted = (shape: unknown) => isRecord(shape) && shape.kind === "arrow" && shape.through !== undefined

const placeable = (value: unknown): value is Point =>
  Array.isArray(value) &&
  value.length === figureFacts.triple &&
  value.every((each) => typeof each === "number" && Number.isFinite(each) && Math.abs(each) <= figureFacts.reach)

function spotOf(faces: Float64Array, part: number, cut?: Cut): readonly [number, number, number] | undefined {
  const seen: Point[] = []
  const take = (x: number, y: number, z: number) => seen.push([x, y, z])
  let crossed = false
  for (let at = 0; at < faces.length; at += route.stride) {
    if (partAt(faces[at + route.id]! + 1) !== part) continue
    if (!cut || cut.whole[part]) {
      for (let corner = 0; corner < route.corners; corner++) take(...vertexAt(faces, at + corner * route.vertex))
      continue
    }
    const removed = [0, 1, 2].filter((corner) => gone(faces, at + corner * route.vertex, cut)).length
    crossed ||= removed > 0 && removed < route.corners
    kept(faces, at, route.vertex, cut, take)
  }
  if (!seen.length) return undefined
  const [left, right] = [Math.min(...seen.map((p) => p[0])), Math.max(...seen.map((p) => p[0]))]
  const [top, bottom] = [Math.min(...seen.map((p) => p[1])), Math.max(...seen.map((p) => p[1]))]
  const [x, y] = [(left + right) / 2, (top + bottom) / 2]
  const reach = Math.max(right - left, bottom - top) * route.near
  const near = seen.filter((p) => Math.abs(p[0] - x) <= reach && Math.abs(p[1] - y) <= reach)
  const front = Math.max(...(near.length ? near : seen).map((p) => p[2]))
  const flat = cut && crossed && Math.abs(cut.normal[2]) > route.edgeOn
  return [x, y, flat ? Math.max(front, (cut.offset - cut.normal[0] * x - cut.normal[1] * y) / cut.normal[2]) : front]
}

function frontAt(faces: Float64Array, x: number, y: number, reach: number, cut?: Cut) {
  let best = -Infinity
  let covered = false
  for (let at = 0; at < faces.length; at += route.stride) {
    const [ax, ay, az] = [faces[at]!, faces[at + 1]!, faces[at + 2]!]
    const b = at + route.vertex,
      c = b + route.vertex
    const [bx, by, bz] = [faces[b]! - ax, faces[b + 1]! - ay, faces[b + 2]! - az]
    const [cx, cy, cz] = [faces[c]! - ax, faces[c + 1]! - ay, faces[c + 2]! - az]
    if (
      Math.min(0, bx, cx) + ax > x + reach ||
      Math.max(0, bx, cx) + ax < x - reach ||
      Math.min(0, by, cy) + ay > y + reach ||
      Math.max(0, by, cy) + ay < y - reach
    )
      continue
    const det = bx * cy - by * cx
    if (Math.abs(det) < figureFacts.smallest * figureFacts.smallest) continue
    const part = partAt(faces[at + route.id]! + 1)
    for (const [px, py] of [
      [x, y],
      [x - reach, y],
      [x + reach, y],
      [x, y - reach],
      [x, y + reach],
    ] as const) {
      const [dx, dy] = [px - ax, py - ay]
      const s = (dx * cy - dy * cx) / det,
        t = (bx * dy - by * dx) / det
      if (s < 0 || t < 0 || s + t > 1) continue
      const depth = az + s * bz + t * cz
      const open = cut !== undefined && !cut.whole[part]
      if (open && cut.normal[0] * px + cut.normal[1] * py + cut.normal[2] * depth > cut.offset) continue
      covered ||= open
      best = Math.max(best, depth)
    }
  }
  if (!covered || !cut || cut.normal[2] <= route.edgeOn) return best
  return Math.max(best, (cut.offset - cut.normal[0] * x - cut.normal[1] * y) / cut.normal[2])
}

const vertexAt = (faces: Float64Array, i: number): Point => [faces[i]!, faces[i + 1]!, faces[i + 2]!]

function spanOf(faces: Float64Array) {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity]
  for (let at = 0; at < faces.length; at += route.stride)
    for (let corner = 0; corner < route.corners; corner++) {
      const i = at + corner * route.vertex
      left = Math.min(left, faces[i]!)
      right = Math.max(right, faces[i]!)
      top = Math.min(top, faces[i + 1]!)
      bottom = Math.max(bottom, faces[i + 1]!)
    }
  return left > right ? 0 : Math.max(right - left, bottom - top)
}

export function routed(
  part: Readonly<Record<string, unknown>>,
  names: readonly string[],
  faces: Float64Array,
  { sinA, cosA, sinE, cosE }: View,
  cut?: Cut,
): Readonly<Record<string, unknown>> {
  const { through, ...shape } = part.shape as Readonly<Record<string, unknown>>
  const stray = ["at", "rotate", "scale", "repeat"].find((key) => part[key] !== undefined)
  if (stray !== undefined) fail("parts", `an arrow that runs through parts takes no ${stray}: remove ${stray}`)
  if (shape.points !== undefined || shape.arc !== undefined)
    fail("parts", "an arrow takes through, points or arc, only one")
  if (!Array.isArray(through) || through.length < 2 || through.length > route.most)
    fail(
      "parts",
      `an arrow needs through as a list of 2 to ${String(route.most)} part names or [x, y, z] points, in the order the flow passes`,
    )
  const world = ([x, y, depth]: readonly number[]): Point => [
    x! * sinA + y! * cosA * sinE + depth! * cosA * cosE,
    -x! * cosA + y! * sinA * sinE + depth! * sinA * cosE,
    -y! * cosE + depth! * sinE,
  ]
  const screen = ([x, y, z]: Point): Point => [
    x * sinA - y * cosA,
    (x * cosA + y * sinA) * sinE - z * cosE,
    (x * cosA + y * sinA) * cosE + z * sinE,
  ]
  const stops = (through as readonly unknown[]).map((entry) => {
    if (placeable(entry)) return { spot: screen(entry), named: false }
    if (typeof entry !== "string" || !names.includes(entry))
      return fail(
        "parts",
        `an arrow's through lists part names or [x, y, z] points; ${quote(String(entry))} names no part. Use a name from parts`,
      )
    const spot = spotOf(faces, names.indexOf(entry), cut)
    if (!spot)
      return fail(
        "parts",
        `an arrow's through names ${quote(entry)}, which the section removes: list it in section whole, or name a part that shows`,
      )
    return { spot, named: true }
  })
  const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!)
  const kept = stops.filter((stop, at) => at === 0 || apart(stop.spot, stops[at - 1]!.spot) > figureFacts.smallest)
  if (kept.length < 2)
    fail(
      "parts",
      "an arrow's through stops all sit at one spot on the slide: name parts in different places, or add a point",
    )
  const lengths = kept.slice(1).map((stop, at) => apart(stop.spot, kept[at]!.spot))
  const length = lengths.reduce((sum, each) => sum + each, 0)
  const span = spanOf(faces)
  const radius = shape.radius ?? Math.max(figureFacts.smallest, length / route.thinness, span / route.figure)
  const lift = typeof radius === "number" ? radius * 2 : 0
  const spare = route.most - kept.length
  const path: number[][] = []
  for (const [at, stop] of kept.entries()) {
    path.push([...stop.spot.slice(0, 2), stop.spot[2]! + (stop.named ? lift : 0)])
    const next = kept[at + 1]
    if (!next) break
    const steps = Math.min(Math.floor((spare * lengths[at]!) / length), Math.ceil(lengths[at]! / (span / route.steps)))
    for (let step = 1; step <= steps; step++) {
      const t = step / (steps + 1)
      path.push(stop.spot.map((each, j) => each + (next.spot[j]! - each) * t))
    }
  }
  const reach = typeof radius === "number" ? radius : 0
  const needed = path.map(([x, y, depth]) => Math.max(depth!, frontAt(faces, x!, y!, reach, cut) + lift))
  const widened = needed.map((_, at) => Math.max(...needed.slice(Math.max(0, at - 1), at + 2)))
  const smooth = widened.map((each, at) => {
    const near = [widened[at - 1] ?? each, each, each, widened[at + 1] ?? each]
    return Math.max(needed[at]!, near.reduce((sum, value) => sum + value, 0) / near.length)
  })
  return { ...shape, radius, points: path.map(([x, y], at) => world([x!, y!, smooth[at]!])) }
}
