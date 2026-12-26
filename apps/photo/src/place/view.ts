import type { Vector } from "./camera.ts"
import type { Kinds } from "./kinds.ts"
import type { Space } from "./space.ts"
import { degrees, seenFrom, type Floor, type Spot, type Thing } from "./spots.ts"

export type Look = { readonly eye: Vector; readonly look: Vector; readonly mm: number }
export type View = Look & {
  readonly fills: number
  readonly stretch: number
  readonly seen: number
  readonly block: number
  readonly keeps: number
  readonly cost: number
}

type Put = readonly [number, number, number]
export type Lens = {
  readonly put: (each: number) => Put
  readonly ray: (x: number, y: number) => Vector
}

export function lensOf({ at }: Pick<Space, "at">, { eye, look, mm }: Look, ratio: number): Lens {
  const long = Math.hypot(look[0] - eye[0], look[1] - eye[1], look[2] - eye[2])
  const [aheadX, aheadY, aheadZ] = [(look[0] - eye[0]) / long, (look[1] - eye[1]) / long, (look[2] - eye[2]) / long]
  const flat = Math.hypot(aheadX, aheadZ)
  const [rightX, rightZ] = [-aheadZ / flat, aheadX / flat]
  const up: Vector = [-rightZ * aheadY, rightZ * aheadX - rightX * aheadZ, rightX * aheadY]
  const halfWide = 18 / mm
  const halfHigh = halfWide / ratio
  return {
    put(each) {
      const x = at[each * 3]! - eye[0]
      const y = at[each * 3 + 1]! - eye[1]
      const z = at[each * 3 + 2]! - eye[2]
      const deep = x * aheadX + y * aheadY + z * aheadZ
      return [(x * rightX + z * rightZ) / deep / halfWide, (x * up[0] + y * up[1] + z * up[2]) / deep / halfHigh, deep]
    },
    ray: (x, y) => [
      aheadX + rightX * x * halfWide + up[0] * y * halfHigh,
      aheadY + up[1] * y * halfHigh,
      aheadZ + rightZ * x * halfWide + up[2] * y * halfHigh,
    ],
  }
}

const rays = { across: 13, down: 9, top: 4 } as const
const farAway = 60

function sharesOf(space: Space, { eye }: Look, { ray }: Lens, ground: number) {
  const { right, up, ahead, focal, wide, high } = space
  const inside = (x: number, y: number) => {
    const way = ray(x, y)
    const long = way[1] < -1e-3 ? Math.min(farAway, (ground - eye[1]) / way[1]) : farAway
    const [px, py, pz] = [eye[0] + way[0] * long, eye[1] + way[1] * long, eye[2] + way[2] * long]
    const deep = -(px * right[2] + py * up[2] - pz * ahead[2])
    if (deep <= 0.02) return false
    const across = ((px * right[0] + py * up[0] - pz * ahead[0]) / deep) * (focal / wide)
    const down = ((px * right[1] + py * up[1] - pz * ahead[1]) / deep) * (focal / high)
    return Math.abs(across) < 0.53 && Math.abs(down) < 0.52
  }
  const rows = Array.from({ length: rays.down + 1 }, (_, row) =>
    Array.from({ length: rays.across }, (__, column) =>
      inside(((column + 0.5) / rays.across) * 2 - 1, row === rays.down ? -1 : 1 - ((row + 0.5) / rays.down) * 2),
    ),
  )
  const share = (some: readonly (readonly boolean[])[]) => some.flat().filter(Boolean).length / some.flat().length
  return {
    all: share(rows.slice(0, rays.down)),
    top: share(rows.slice(0, rays.top)),
    low: share(rows.slice(rays.down)),
  }
}

export const filledBy = (space: Space, look: Look, ratio: number, ground: number): number =>
  sharesOf(space, look, lensOf(space, look, ratio), ground).all

const torn = 1.09
const cells = { across: 24, down: 14 } as const

function tearsIn({ wide, high, far }: Space): readonly number[] {
  const tears: number[] = []
  for (let row = 0; row < high; row += 2)
    for (let column = 0; column < wide - 1; column += 1) {
      const each = row * wide + column
      const [one, other] = [far[each]!, far[each + 1]!]
      if (Math.max(one, other) / Math.min(one, other) >= torn) tears.push(each)
    }
  return tears
}

function gapsOf({ wide, high, focal }: Space, { put }: Lens, tears: readonly number[]): number {
  let gaps = 0
  for (const each of tears) {
    const [left, right] = [put(each), put(each + 1)]
    if (left[2] < 0.05 || right[2] < 0.05 || Math.abs(left[1]) >= 1) continue
    const open = Math.min(1, right[0]) - Math.max(-1, left[0])
    if (open > 0.01) gaps += ((open * 2) / high) * (focal / wide)
  }
  return gaps
}

type Behind = { readonly ground: number; readonly far: number; readonly tears: readonly number[] }

function blockOf(space: Space, lens: Lens, { ground, far, tears }: Behind): number {
  const taken = new Set<number>()
  for (let each = 0; each < space.far.length; each += 3) {
    if (space.at[each * 3 + 1]! < ground + 0.05 * far) continue
    const [x, y, deep] = lens.put(each)
    if (deep < 0.03 || deep > far * 0.93 || Math.abs(x) >= 1 || Math.abs(y) >= 1) continue
    taken.add(Math.floor((y * 0.5 + 0.5) * cells.down) * cells.across + Math.floor((x * 0.5 + 0.5) * cells.across))
  }
  return taken.size / (cells.across * cells.down) + Math.min(0.25, gapsOf(space, lens, tears) * 0.5)
}

function keptOf(space: Space, { put }: Lens, { ground, sky }: Kinds): number {
  let [all, now] = [0, 0]
  for (let each = 0; each < space.far.length; each += 5) {
    const counts = (1 - ground[each]!) * (sky[each]! > 0.5 ? 0.12 : 1)
    all += counts
    const [x, y, deep] = put(each)
    if (deep >= 0.03 && Math.abs(x) < 1 && Math.abs(y) < 1) now += counts
  }
  return now / Math.max(1e-6, all)
}

const fillings = [0.62, 0.52, 0.42, 0.34, 0.27, 0.21, 0.16] as const
const lowered = [0.06, 0.12, 0.18, 0.24, 0.3] as const
const walkedLens = 42
const filmShort = 1_080
export const filmWide = (ratio: number): number => filmShort * Math.max(1, ratio)

export type Asked = { readonly photoWide: number; readonly ratio: number; readonly kinds: Kinds }

export function viewOf(space: Space, spot: Spot, thing: Thing, { photoWide, ratio, kinds }: Asked): View {
  const flat = Math.hypot(spot.at[0], spot.at[2]) || 1e-6
  const lowest = Math.max(3, Math.min(seenFrom, spot.steep))
  const heights = [{ own: true, steep: spot.steep }]
  for (let steep = lowest; steep <= Math.max(spot.steep, seenFrom) + 0.5; steep += 2)
    heights.push({ own: false, steep })
  const middle: Vector = [spot.at[0], spot.at[1] + thing.tall / 2, spot.at[2]]
  const tears = tearsIn(space)
  let best: View | undefined
  for (const { own, steep } of heights)
    for (const fills of fillings) {
      const lean = steep / degrees
      const [level, lift] = [Math.cos(lean), Math.sin(lean)]
      const big = Math.max(thing.tall * level + thing.deep * lift, thing.wide / ratio / 0.92)
      const mm = own ? (36 * fills * spot.far) / big / ratio : walkedLens
      const halfHigh = 18 / mm / ratio
      const far = own ? spot.far : Math.max(big / (fills * 2 * halfHigh), thing.deep * 1.2)
      const eye: Vector = own
        ? [0, 0, 0]
        : [
            middle[0] - (spot.at[0] / flat) * level * far,
            middle[1] + lift * far,
            middle[2] - (spot.at[2] / flat) * level * far,
          ]
      const stretch = (filmWide(ratio) * mm) / 36 / far / (((space.focal / space.wide) * photoWide) / spot.far)
      for (const down of lowered) {
        if (down !== lowered[0] && 0.5 + down + fills / 2 > 0.92) continue
        const look: Look = { eye, look: [middle[0], middle[1] + down * 2 * halfHigh * far * level, middle[2]], mm }
        const lens = lensOf(space, look, ratio)
        const shares = sharesOf(space, look, lens, spot.at[1])
        const seenCost =
          (fills < 0.2 ? 2.5 : 0) +
          Math.max(0, steep - seenFrom) / 14 +
          (1 - shares.all) * 6 +
          (1 - shares.top) * 5 +
          (1 - shares.low) * 5 +
          Math.max(0, Math.log2(stretch / 3)) * 2 +
          (fillings[0] - fills) * 1.5 +
          down +
          (own ? 0 : 1)
        if (best !== undefined && seenCost >= best.cost) continue
        const keeps = keptOf(space, lens, kinds)
        const keptCost = seenCost + Math.max(0, 0.5 - keeps) * 9
        if (best !== undefined && keptCost >= best.cost) continue
        const block = blockOf(space, lens, { ground: spot.at[1], far, tears })
        const cost = keptCost + block * 26
        if (best === undefined || cost < best.cost)
          best = { ...look, fills, stretch, seen: shares.all, block, keeps, cost }
      }
    }
  return best!
}

const drawn = { across: 160, down: 90 } as const
const blownUp = 3.2

export function smearedOf(space: Space, { mask }: Floor, look: Look, { photoWide, ratio }: Asked): number {
  const { wide, high, far } = space
  const { put } = lensOf(space, look, ratio)
  const nearest = new Float32Array(drawn.across * drawn.down).fill(Number.POSITIVE_INFINITY)
  const smeared = new Uint8Array(nearest.length)
  const onePixel = filmWide(ratio) / (photoWide / wide)
  const cover = (corners: readonly number[]) => {
    const depths = corners.map((each) => far[each]!)
    if (Math.max(...depths) > Math.min(...depths) * torn) return
    const places = corners.map(put)
    if (places.some(([, , deep]) => deep < 0.05)) return
    const across = places.map(([x]) => (x * 0.5 + 0.5) * drawn.across)
    const down = places.map(([, y]) => (0.5 - y * 0.5) * drawn.down)
    const deep = Math.max(...places.map(([, , each]) => each))
    const [left, right, top, bottom] = [Math.min(...across), Math.max(...across), Math.min(...down), Math.max(...down)]
    const grown = Math.max((right - left) / drawn.across, (bottom - top) / drawn.down / ratio) * onePixel
    const soft = mask[corners[0]!] !== 1 && grown > blownUp ? 1 : 0
    for (let row = Math.max(0, Math.floor(top)); row <= Math.min(drawn.down - 1, Math.floor(bottom)); row += 1)
      for (let x = Math.max(0, Math.floor(left)); x <= Math.min(drawn.across - 1, Math.floor(right)); x += 1) {
        const at = row * drawn.across + x
        if (deep >= nearest[at]!) continue
        nearest[at] = deep
        smeared[at] = soft
      }
  }
  for (let row = 1; row < high; row += 1)
    for (let column = 1; column < wide; column += 1) {
      const own = row * wide + column
      cover([own - wide - 1, own - wide, own - 1, own])
    }
  return smeared.reduce((sum, one) => sum + one, 0) / smeared.length
}
