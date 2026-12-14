import { BlockPropertyError, counts } from "../../tree/index.js"
import { figureFacts } from "./facts.js"
import { bevelRoom } from "./mesh-edge.js"
import { type Pair, creaseCos, meshFacts, refuse } from "./mesh-math.js"

const edgeFacts = counts({
  share: 0.08,
  power: 0.65,
  thinCap: 0.08,
  spanCap: 0.05,
  worth: 0.04,
  legal: 0.45,
  preferredSteps: 2,
  tangent: 0.45,
  hundredths: 100,
  fullTurn: 360,
  sceneTriangles: 120_000,
  sweepSlack: 0.25,
  boxCells: 12,
  solidFlats: 3,
  caps: 4,
  openSurfaces: 3,
})

type Mode = "round" | "cheap" | "sharp"

let mode: Mode = "round"
let roomLeft: number = edgeFacts.sceneTriangles

export const sceneTriangleRoom = edgeFacts.sceneTriangles

export function withEdgeMode<T>(next: Mode, run: () => T): T {
  const previous = mode
  mode = next
  try {
    return run()
  } finally {
    mode = previous
  }
}

export function useTriangleRoom(room: number) {
  roomLeft = room
}

export function triangleRoom(): number {
  return roomLeft
}

export function edgeMode(): Mode {
  return mode
}

export function edgeRadius(thin: number, span: number): number {
  const narrow = Math.min(thin, span)
  const wide = Math.max(thin, span)
  if (!(narrow > 0) || !(wide > 0)) return 0
  const grown = edgeFacts.share * Math.sqrt(narrow * wide) ** edgeFacts.power
  const capped = Math.min(grown, narrow * edgeFacts.thinCap, wide * edgeFacts.spanCap)
  return capped < edgeFacts.worth ? 0 : capped
}

function stepsThatFit(room: number, cost: (steps: number) => number): number {
  if (mode === "sharp") return 0
  const cap = mode === "cheap" ? 1 : edgeFacts.preferredSteps
  for (let steps = cap; steps >= 1; steps -= 1) if (cost(steps) <= room) return steps
  return 0
}

function chosen(thin: number, span: number, legal: number, room: number, cost: (steps: number) => number) {
  if (mode === "sharp") return { radius: 0, steps: 0 }
  const wanted = Math.min(edgeRadius(thin, span), legal)
  if (wanted < figureFacts.smallest) return { radius: 0, steps: 0 }
  const steps = stepsThatFit(room, cost)
  return steps === 0 ? { radius: 0, steps: 0 } : { radius: wanted, steps }
}

export function defaultBox(size: readonly number[], room: number) {
  const thin = Math.min(...size)
  const span = Math.max(...size)
  return chosen(thin, span, (thin / 2) * edgeFacts.legal, room, (steps) => {
    const len = steps * 2 + 2
    return (len - 1) ** 2 * edgeFacts.boxCells
  })
}

export function defaultCylinder(
  spec: {
    readonly radius: number
    readonly height: number
    readonly bore: number
    readonly segments: number
    readonly sweep: number
  },
  room: number,
) {
  const wall = spec.bore > 0 ? spec.radius - spec.bore : spec.radius * 2
  const thin = Math.min(spec.height, wall)
  const span = Math.max(spec.height, spec.radius * 2)
  const limit = Math.min(spec.height / 2, spec.bore > 0 ? wall / 2 : spec.radius)
  return chosen(thin, span, limit * edgeFacts.legal, room, (steps) => cylinderCost(spec, steps))
}

function cylinderCost(
  spec: { readonly bore: number; readonly segments: number; readonly sweep: number },
  arcSteps: number,
): number {
  const around =
    spec.sweep >= edgeFacts.fullTurn
      ? spec.segments
      : Math.max(1, Math.ceil((spec.segments * spec.sweep) / edgeFacts.fullTurn))
  const bands = edgeFacts.solidFlats + (spec.bore > 0 ? 1 : 0) + (spec.bore > 0 ? meshFacts.quadrants : 2) * arcSteps
  const caps = spec.sweep >= edgeFacts.fullTurn ? 0 : (bands + 2) * edgeFacts.caps
  return bands * around * 2 + caps
}

export function defaultExtrude(
  outline: readonly Pair[],
  holes: readonly (readonly Pair[])[],
  height: number,
  room: number,
): { radius: number; steps: number } {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const [x, y] of outline) {
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  const width = maxX - minX
  const depth = maxY - minY
  const thin = Math.min(height, width, depth)
  const span = Math.max(height, width, depth)
  const limit = bevelRoom(outline, holes, height)
  const pick = chosen(thin, span, limit * edgeFacts.legal, room, (steps) => extrudeCost(outline, holes, height, steps))
  if (pick.radius <= 0) return pick
  return pick.radius <= limit ? pick : { radius: limit, steps: pick.steps }
}

function extrudeCost(
  outline: readonly Pair[],
  holes: readonly (readonly Pair[])[],
  height: number,
  steps: number,
): number {
  const points = outline.length + holes.reduce((sum, loop) => sum + loop.length, 0)
  const wall = height / 2 > figureFacts.level ? 1 : 0
  return points * (steps * 2 + wall) * 2 + points * edgeFacts.caps
}

const sub2 = (a: Pair, b: Pair): Pair => [a[0] - b[0], a[1] - b[1]]
const add2 = (a: Pair, b: Pair): Pair => [a[0] + b[0], a[1] + b[1]]
const mul2 = (a: Pair, by: number): Pair => [a[0] * by, a[1] * by]
const len2 = (a: Pair) => Math.hypot(a[0], a[1])

function unit2(a: Pair): Pair | undefined {
  const size = len2(a)
  if (size < figureFacts.smallest) return undefined
  return [a[0] / size, a[1] / size]
}

function areaOf(loop: readonly Pair[]): number {
  let sum = 0
  for (let at = 0; at < loop.length; at += 1) {
    const [z, r] = loop[at]!
    const [nz, nr] = loop[(at + 1) % loop.length]!
    sum += z * nr - nz * r
  }
  return sum / 2
}

function asLoop(profile: readonly Pair[], open: boolean): readonly Pair[] {
  if (open) return profile
  const first = profile[0]!
  const last = profile[profile.length - 1]!
  const loop = first[0] === last[0] && first[1] === last[1] ? profile.slice(0, -1) : [...profile]
  return areaOf(loop) < 0 ? [...loop].reverse() : loop
}

function filletCorner(prev: Pair, curr: Pair, next: Pair, radius: number, steps: number) {
  const d1 = unit2(sub2(curr, prev))
  const d2 = unit2(sub2(next, curr))
  if (!d1 || !d2 || curr[1] <= figureFacts.level)
    return { points: [curr] as readonly Pair[], max: Number.POSITIVE_INFINITY }
  const cross = d1[0] * d2[1] - d1[1] * d2[0]
  const dot = Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1]))
  const delta = Math.acos(dot)
  if (Math.abs(cross) <= figureFacts.level || delta <= Math.acos(creaseCos) || delta > Math.PI - edgeFacts.sweepSlack)
    return { points: [curr] as readonly Pair[], max: Number.POSITIVE_INFINITY }
  const tan = Math.tan(delta / 2)
  const cap = (edgeFacts.tangent * Math.min(len2(sub2(curr, prev)), len2(sub2(next, curr)))) / tan
  const turn = Math.sign(cross)
  const travel = Math.min(radius, cap)
  if (travel < figureFacts.smallest) return { points: [curr] as readonly Pair[], max: cap }
  const distance = travel * tan
  const start = sub2(curr, mul2(d1, distance))
  const end = add2(curr, mul2(d2, distance))
  const center = add2(start, mul2([-d1[1], d1[0]], turn * travel))
  const a0 = Math.atan2(start[1] - center[1], start[0] - center[0])
  const a1 = Math.atan2(end[1] - center[1], end[0] - center[0])
  let sweep = a1 - a0
  if (turn > 0 && sweep < 0) sweep += Math.PI * 2
  if (turn < 0 && sweep > 0) sweep -= Math.PI * 2
  if (Math.abs(Math.abs(sweep) - delta) > edgeFacts.sweepSlack) return { points: [curr] as readonly Pair[], max: cap }
  const points: Pair[] = []
  for (let step = 0; step <= steps; step += 1) {
    const angle = a0 + (sweep * step) / steps
    const point: Pair = [center[0] + travel * Math.cos(angle), center[1] + travel * Math.sin(angle)]
    if (point[1] < -figureFacts.level) return { points: [curr], max: cap }
    points.push(point[1] < figureFacts.level ? [point[0], 0] : point)
  }
  return { points, max: cap }
}

export function roundedProfile(
  profile: readonly Pair[],
  radius: number,
  steps: number,
  open: boolean,
  strict: boolean,
): readonly Pair[] {
  if (radius <= 0 || steps <= 0 || profile.length < (open ? 2 : figureFacts.triple)) return profile
  const loop = asLoop(profile, open)
  const out: Pair[] = []
  let tightest = Number.POSITIVE_INFINITY
  const push = (point: Pair) => {
    const last = out[out.length - 1]
    if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < figureFacts.smallest) return
    out.push(point)
  }
  for (let at = 0; at < loop.length; at += 1) {
    if (open && (at === 0 || at === loop.length - 1)) {
      push(loop[at]!)
      continue
    }
    const prev = loop[(at + loop.length - 1) % loop.length]!
    const next = loop[(at + 1) % loop.length]!
    const corner = filletCorner(prev, loop[at]!, next, radius, steps)
    tightest = Math.min(tightest, corner.max)
    for (const point of corner.points) push(point)
  }
  if (strict && Number.isFinite(tightest) && radius > tightest + figureFacts.level) {
    const most = Math.floor(tightest * edgeFacts.hundredths) / edgeFacts.hundredths
    refuse(
      `a lathe's bevel of ${String(radius)} rounds past its shortest corner: use a bevel of at most ${String(most)}, or widen that corner`,
    )
  }
  const body = out.length >= (open ? 2 : figureFacts.triple) ? out : profile
  return !open && areaOf(body) < 0 ? [...body].reverse() : body
}

function profileBounds(profile: readonly Pair[]) {
  let minZ = Infinity
  let maxZ = -Infinity
  let maxR = 0
  for (const [z, r] of profile) {
    minZ = Math.min(minZ, z)
    maxZ = Math.max(maxZ, z)
    maxR = Math.max(maxR, r)
  }
  const height = Math.max(maxZ - minZ, figureFacts.smallest)
  const width = Math.max(maxR * 2, figureFacts.smallest)
  return { thin: Math.min(height, width), span: Math.max(height, width) }
}

export function roundedLathe(
  profile: readonly Pair[],
  explicitRadius: number | undefined,
  open: boolean,
  segments: number,
  sweep: number,
  room: number,
): readonly Pair[] {
  const bounds = profileBounds(profile)
  const wanted = explicitRadius ?? edgeRadius(bounds.thin, bounds.span)
  if (wanted < figureFacts.smallest) return profile
  const around =
    sweep >= edgeFacts.fullTurn ? segments : Math.max(1, Math.ceil((segments * sweep) / edgeFacts.fullTurn))
  const explicit = explicitRadius !== undefined
  const steps = explicit
    ? meshFacts.bevelSteps
    : stepsThatFit(room, (count) => {
        const grown = profile.length * (1 + count)
        return (open ? grown * edgeFacts.openSurfaces : grown) * around * 2
      })
  if (steps <= 0) return profile
  try {
    return roundedProfile(profile, wanted, steps, open, explicit)
  } catch (error) {
    if (explicit || !(error instanceof BlockPropertyError)) throw error
    return profile
  }
}
