import { BlockPropertyError, counts } from "../../tree/index.js"
import { figureFacts } from "./facts.js"
import { type Emit, type Pair, type Vertex, add, dot3, quad, refuse, scale, simpleLoop, sub } from "./mesh-math.js"
import type { TubeFrames } from "./mesh-sweep.js"

const { hundredths, searchSteps } = counts({ hundredths: 100, searchSteps: 24 })
export const thinnestWall = 2 * figureFacts.smallest

const below = (value: number) => (Math.floor(value * hundredths) / hundredths).toFixed(2)
const thinner = (value: number) => (Math.ceil(value * hundredths) - 1) / hundredths

function bendRoom({ points, tangents }: TubeFrames): number {
  let room = Number.POSITIVE_INFINITY
  for (let at = 0; at + 1 < points.length; at++) {
    const step = sub(points[at + 1]!, points[at]!)
    const cos = dot3(tangents[at]!, tangents[at + 1]!)
    const sin = Math.sqrt(Math.max(0, 1 - cos * cos))
    if (sin < figureFacts.level) continue
    room = Math.min(room, Math.min(dot3(step, tangents[at]!), dot3(step, tangents[at + 1]!)) / sin)
  }
  return room
}

export function hollowTube(frames: TubeFrames, radius: number, wall: number, emit: Emit) {
  const room = bendRoom(frames)
  if (radius >= room - figureFacts.level) {
    const limit = thinner(room - figureFacts.level)
    const fix = wall >= limit ? ` and a wall of ${String(figureFacts.smallest)}` : ""
    refuse(
      limit > figureFacts.smallest
        ? `this tube bends too tightly for its outer radius: give a radius of at most ${limit.toFixed(2)}${fix} or widen the bend`
        : "this tube bends too tightly for this radius: widen the bend",
    )
  }
  if (radius <= figureFacts.smallest)
    refuse(`a walled tube needs a radius above ${String(figureFacts.smallest)} and a wall below the radius`)
  if (wall >= radius)
    refuse(`a tube's wall must be thinner than its radius: give a wall of at most ${thinner(radius).toFixed(2)}`)
  const inner = radius - wall
  const { points, tangents, around } = frames
  const last = points.length - 1
  const segments = around[0]!.length - 1
  const skin = (reach: number, sign: number) =>
    around.map((ring, at) => ring.map((n): Vertex => ({ p: add(points[at]!, scale(n, reach)), n: scale(n, sign) })))
  const outside = skin(radius, 1)
  const inside = skin(inner, -1)
  for (const rings of [outside, inside])
    for (let at = 0; at < last; at++)
      for (let step = 0; step < segments; step++)
        quad(emit, rings[at]![step]!, rings[at]![step + 1]!, rings[at + 1]![step + 1]!, rings[at + 1]![step]!)
  for (const [at, sign] of [
    [0, -1],
    [last, 1],
  ] as const) {
    const n = scale(tangents[at]!, sign)
    const rim = (ring: readonly Vertex[], step: number): Vertex => ({ p: ring[step]!.p, n })
    for (let step = 0; step < segments; step++)
      quad(
        emit,
        rim(outside[at]!, step),
        rim(outside[at]!, step + 1),
        rim(inside[at]!, step + 1),
        rim(inside[at]!, step),
      )
  }
}

const normalOf = (a: Pair, b: Pair, sign: number): Pair => {
  const dz = b[0] - a[0]
  const dr = b[1] - a[1]
  const size = Math.hypot(dz, dr)
  return [(-dr / size) * sign, (dz / size) * sign]
}

function towardAxis(line: readonly Pair[]): number {
  const first = line[0]!
  const last = line[line.length - 1]!
  const loop: readonly Pair[] = [...line, [last[0], 0], [first[0], 0]]
  const twice = loop.reduce((sum, [z, r], at) => {
    const [nz, nr] = loop[(at + 1) % loop.length]!
    return sum + z * nr - nz * r
  }, 0)
  return Math.sign(twice)
}

function offset(line: readonly Pair[], wall: number, sign: number): readonly Pair[] {
  const normals = line.slice(1).map((to, at) => normalOf(line[at]!, to, sign))
  const moved = line.map(([z, r], at): Pair => {
    const before = normals[at - 1] ?? normals[at]!
    const after = normals[at] ?? normals[at - 1]!
    const sum: Pair = [before[0] + after[0], before[1] + after[1]]
    const size = Math.hypot(sum[0], sum[1])
    const lean = size > figureFacts.level ? (sum[0] * after[0] + sum[1] * after[1]) / size : 0
    if (lean < figureFacts.level) return [z, -1]
    const reach = wall / lean
    return [z + (sum[0] / size) * reach, r + (sum[1] / size) * reach]
  })
  const onAxis = (at: number, next: number): Pair => {
    const point = moved[at]!
    if (line[at]![1] > figureFacts.level) return point
    const dz = line[next]![0] - line[at]![0]
    const dr = line[next]![1] - line[at]![1]
    return Math.abs(dr) < figureFacts.level ? point : [point[0] - (point[1] * dz) / dr, 0]
  }
  const last = line.length - 1
  return [onAxis(0, 1), ...moved.slice(1, last), onAxis(last, last - 1)]
}

function walled(line: readonly Pair[], wall: number, sign: number): readonly Pair[] | undefined {
  const inner = offset(line, wall, sign)
  if (inner.some(([, r], at) => r < 0 || (r <= figureFacts.level && line[at]![1] > figureFacts.level))) return undefined
  const loop = [...line, ...[...inner].reverse()].filter(
    (point, at, all) =>
      at === 0 || Math.hypot(point[0] - all[at - 1]![0], point[1] - all[at - 1]![1]) > figureFacts.level,
  )
  try {
    return simpleLoop(loop, "this lathe")
  } catch (error) {
    if (error instanceof BlockPropertyError) return undefined
    throw error
  }
}

export function walledProfile(line: readonly Pair[], wall: number): readonly Pair[] {
  const sign = towardAxis(line)
  if (sign === 0 || !walled(line, thinnestWall, sign))
    refuse("this lathe line crosses or doubles back on itself: trace the outer side once, from one end to the other")
  const loop = walled(line, wall, sign)
  if (loop) return loop
  let fits = thinnestWall
  let fails = wall
  for (let step = 0; step < searchSteps; step++) {
    const middle = (fits + fails) / 2
    if (walled(line, middle, sign)) fits = middle
    else fails = middle
  }
  return refuse(`this lathe has no room for a wall of ${String(wall)}: give a wall of at most ${below(fits)}`)
}
