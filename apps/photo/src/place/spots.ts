import type { Vector } from "./camera.ts"
import type { Space } from "./space.ts"

export type Thing = { readonly wide: number; readonly tall: number; readonly deep: number; readonly table: boolean }

export type Spot = {
  readonly across: number
  readonly down: number
  readonly at: Vector
  readonly far: number
  readonly steep: number
  readonly lit: number
  readonly score: number
}

export type Floor = { readonly mask: Uint8Array; readonly share: number }

export const degrees = 180 / Math.PI
export const seenFrom = 10
const level = 0.9
const farthest = 40
const steps = 64
const mostSlope = 0.3
const mostSpots = 8

export const bump = (value: number, wide: number): number => Math.exp(-((value / wide) ** 2))

export function floorOf({ at, face, far }: Space, sure?: Uint8Array): Floor {
  const mask = far.map((distance, each) =>
    face[each * 3 + 1]! > level && at[each * 3 + 1]! < -0.08 && distance < farthest && sure?.[each] !== 0 ? 1 : 0,
  )
  return { mask: Uint8Array.from(mask), share: mask.reduce((sum, one) => sum + one, 0) / mask.length }
}

type Bed = { readonly height: number; readonly slope: number; readonly rough: number; readonly free: number }

function bedAt({ at, far, focal, wide, high }: Space, mask: Uint8Array, own: number, reach: number): Bed | undefined {
  const [x, z] = [at[own * 3]!, at[own * 3 + 2]!]
  const [column, row] = [own % wide, Math.floor(own / wide)]
  const radius = Math.max(3, Math.ceil((reach / far[own]!) * focal))
  const step = Math.max(1, Math.floor(radius / 9))
  const points: (readonly [number, number, number])[] = []
  let looked = 0
  for (let r = Math.max(0, row - radius); r <= Math.min(high - 1, row + radius); r += step)
    for (let c = Math.max(0, column - radius); c <= Math.min(wide - 1, column + radius); c += step) {
      const each = r * wide + c
      const [dx, dz] = [at[each * 3]! - x, at[each * 3 + 2]! - z]
      const inside = dx * dx + dz * dz < reach * reach
      if (!inside && Math.hypot(c - column, (r - row) * 2.2) > radius * 0.8) continue
      looked += 1
      if (inside && mask[each] === 1) points.push([dx, dz, at[each * 3 + 1]!])
    }
  if (points.length < 8) return undefined
  const plane = planeOf(points, 1e-4 * points.length * reach * reach)
  if (plane === undefined) return undefined
  const [height, alongX, alongZ] = plane
  const missed = points.reduce((sum, [dx, dz, y]) => sum + (y - height - alongX * dx - alongZ * dz) ** 2, 0)
  return {
    height,
    slope: Math.hypot(alongX, alongZ),
    rough: Math.sqrt(missed / points.length),
    free: points.length / looked,
  }
}

function planeOf(points: readonly (readonly [number, number, number])[], held: number): Vector | undefined {
  let [b, c, d, e, f, p, q, r] = [0, 0, held, 0, held, 0, 0, 0]
  for (const [x, z, y] of points) {
    b += x
    c += z
    d += x * x
    e += x * z
    f += z * z
    p += y
    q += y * x
    r += y * z
  }
  const a = points.length
  const whole = a * (d * f - e * e) - b * (b * f - e * c) + c * (b * e - d * c)
  if (Math.abs(whole) < 1e-12) return undefined
  return [
    (p * (d * f - e * e) - b * (q * f - e * r) + c * (q * e - d * r)) / whole,
    (a * (q * f - e * r) - p * (b * f - e * c) + c * (b * r - q * c)) / whole,
    (a * (d * r - q * e) - b * (b * r - q * c) + p * (b * e - d * c)) / whole,
  ]
}

function crowded({ at }: Space, spot: Vector, reach: number, tall: number): boolean {
  let near = 0
  for (let each = 0; each < at.length; each += 6) {
    const above = at[each + 1]! - spot[1]
    if (above < Math.max(0.02, tall * 0.2) || above > tall) continue
    if ((at[each]! - spot[0]) ** 2 + (at[each + 2]! - spot[2]) ** 2 >= reach * reach) continue
    near += 1
    if (near > 3) return true
  }
  return false
}

type Asked = { readonly lit: Float32Array; readonly table: Float32Array }

function spotAt(space: Space, floor: Floor, thing: Thing, own: number, { lit, table }: Asked): Spot | undefined {
  const { wide, high, at, focal } = space
  const foot = Math.max(thing.wide, thing.deep) / 2
  const reach = Math.max(foot * 1.25, space.far[own]! * 0.02)
  const bed = bedAt(space, floor.mask, own, reach)
  if (bed === undefined || bed.free < 0.8 || bed.slope > mostSlope) return undefined
  const spot: Vector = [at[own * 3]!, bed.height, at[own * 3 + 2]!]
  if (crowded(space, spot, foot * 1.15, thing.tall)) return undefined
  const flat = Math.hypot(spot[0], spot[2])
  const far = Math.hypot(flat, bed.height)
  const lean = Math.atan2(-bed.height, flat)
  const fills = ((thing.tall * Math.cos(lean) + thing.deep * Math.sin(lean)) / far) * (focal / high)
  const across = ((own % wide) + 0.5) / wide
  const down = (Math.floor(own / wide) + 0.5) / high
  if (down - fills < 0.02) return undefined
  const steep = lean * degrees
  const around = bedAt(space, floor.mask, own, reach * 3)?.free ?? 0.3
  const score =
    (0.15 + bump(across - 0.5, 0.3) * bump(down - 0.8, 0.22)) *
    (0.2 + bump(bed.rough, Math.max(0.02 * space.far[own]!, 0.1 * thing.tall))) *
    (0.15 + bump(Math.max(0, steep - seenFrom), 22)) *
    (1.1 - Math.exp(-fills / 0.12)) *
    (0.3 + around) *
    (0.5 + lit[own]!) *
    (thing.table ? 1 + 1.5 * table[own]! : 1)
  return { across, down, at: spot, far, steep, lit: lit[own]!, score }
}

export function spotsOf(space: Space, floor: Floor, thing: Thing, asked: Asked): readonly Spot[] {
  const { wide, high } = space
  const step = Math.max(2, Math.round(wide / steps))
  const found: Spot[] = []
  for (let row = step; row < high - 2; row += step)
    for (let column = step; column < wide - step; column += step) {
      const own = row * wide + column
      const spot = floor.mask[own] === 1 ? spotAt(space, floor, thing, own, asked) : undefined
      if (spot !== undefined) found.push(spot)
    }
  const kept: Spot[] = []
  for (const spot of found.sort((one, other) => other.score - one.score)) {
    if (kept.every(({ across, down }) => Math.hypot(across - spot.across, down - spot.down) > 0.12)) kept.push(spot)
    if (kept.length === mostSpots) break
  }
  return kept
}
