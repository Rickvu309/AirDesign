import { BufferAttribute, BufferGeometry, Vector3 } from "three"
import type { Depths } from "./depth.js"
import type { Plan } from "./plan.js"

type Placing = Pick<Plan, "up" | "right" | "ahead" | "lens" | "metre">
type Sheet = Pick<Depths, "wide" | "high" | "far">
type Bordered = Sheet & { readonly edge?: number }

const tear = 1.09
const block = 4
const smooth = 0.003
const metresBeyond = 30
const border = 0.12
const flush = 1.004
const alike = 0.25

function rayAt({ up, right, ahead, lens }: Placing, { wide, high }: Sheet, u: number, v: number, into: Vector3) {
  const x = (u - 0.5) / lens
  const y = ((0.5 - v) * high) / wide / lens
  return into.set(
    x * right.x + y * right.y - right.z,
    x * up.x + y * up.y - up.z,
    -(x * ahead.x + y * ahead.y - ahead.z),
  )
}

export function levelAround(sheet: Sheet, placing: Placing, foot: Vector3, reach: number): Float32Array {
  const { wide, high, far } = sheet
  const ray = new Vector3()
  return far.map((own, at) => {
    rayAt(placing, sheet, ((at % wide) + 0.5) / wide, (Math.floor(at / wide) + 0.5) / high, ray)
    if (ray.y > -0.01) return own
    const level = foot.y / ray.y
    const beside = Math.hypot(ray.x * own - foot.x, ray.z * own - foot.z)
    const apart = Math.abs(ray.y * own - foot.y)
    return beside < reach && apart < reach * 0.015 && Math.abs(level / own - 1) < 0.5 ? level * flush : own
  })
}

export function bordered(sheet: Sheet, placing: Placing, ground: number): Bordered {
  const edge = Math.round(sheet.wide * border)
  const [wide, high] = [sheet.wide + edge * 2, sheet.high + edge * 2]
  const within = (at: number, most: number) => Math.min(most - 1, Math.max(0, at - edge))
  const ray = new Vector3()
  const far = Float32Array.from({ length: wide * high }, (_, at) => {
    const [x, y] = [at % wide, Math.floor(at / wide)]
    const [column, row] = [within(x, sheet.wide), within(y, sheet.high)]
    const own = sheet.far[row * sheet.wide + column]!
    if (x - edge === column && y - edge === row) return own
    rayAt(placing, sheet, (column + 0.5) / sheet.wide, (row + 0.5) / sheet.high, ray)
    const level = ground / ray.y
    if (ray.y > -0.01 || Math.abs(level / own - 1) > alike) return own
    rayAt(placing, sheet, (x - edge + 0.5) / sheet.wide, (y - edge + 0.5) / sheet.high, ray)
    return (ground / Math.min(-0.01, ray.y)) * (own / level)
  })
  return { wide, high, far, edge }
}

type Tearing = { readonly tear: number; readonly beyond: number }

function facesOf({ wide, high, far }: Sheet, { tear: most, beyond }: Tearing): number[] {
  const faces: number[] = []
  const square = (at: number, size: number) => {
    const [a, b, c, d] = [at, at + size, at + size * wide, at + size * wide + size]
    faces.push(a, c, b, b, c, d)
  }
  const whole = (at: number) => {
    const depths = [far[at]!, far[at + 1]!, far[at + wide]!, far[at + wide + 1]!]
    const nearest = Math.min(...depths)
    return nearest >= beyond || Math.max(...depths) <= nearest * most
  }
  const even = (at: number) => {
    const [a, b, c, d] = [0, block, block * wide, block * wide + block].map((off) => 1 / far[at + off]!)
    for (let y = 0; y <= block; y++)
      for (let x = 0; x <= block; x++) {
        const [across, down] = [x / block, y / block]
        const meant =
          across + down <= 1
            ? a! + (b! - a!) * across + (c! - a!) * down
            : d! + (c! - d!) * (1 - across) + (b! - d!) * (1 - down)
        if (Math.abs(far[at + y * wide + x]! * meant - 1) > smooth) return false
      }
    return true
  }
  for (let y = 0; y < high - 1; y += block)
    for (let x = 0; x < wide - 1; x += block) {
      const at = y * wide + x
      if (x + block < wide && y + block < high && even(at)) square(at, block)
      else
        for (let down = y; down < Math.min(high - 1, y + block); down++)
          for (let across = x; across < Math.min(wide - 1, x + block); across++)
            if (whole(down * wide + across)) square(down * wide + across, 1)
    }
  return faces
}

export function sheetOf({ wide, high, far, edge = 0 }: Bordered, placing: Placing, torn: boolean): BufferGeometry {
  const inner = { wide: wide - edge * 2, high: high - edge * 2, far }
  const places = new Float32Array(wide * high * 3)
  const maps = new Float32Array(wide * high * 2)
  const ray = new Vector3()
  for (let at = 0; at < far.length; at++) {
    const [x, y] = [at % wide, Math.floor(at / wide)]
    const u = torn ? (x - edge + 0.5) / inner.wide : x / (wide - 1)
    const v = torn ? (y - edge + 0.5) / inner.high : y / (high - 1)
    rayAt(placing, inner, u, v, ray)
      .multiplyScalar(far[at]!)
      .toArray(places, at * 3)
    maps.set([u, 1 - v], at * 2)
  }
  const ups = new Float32Array(places.length)
  for (let at = 1; at < ups.length; at += 3) ups[at] = 1
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(places, 3))
  geometry.setAttribute("normal", new BufferAttribute(ups, 3))
  geometry.setAttribute("uv", new BufferAttribute(maps, 2))
  const beyond = torn ? metresBeyond * placing.metre : 0
  geometry.setIndex(facesOf({ wide, high, far }, { tear, beyond }))
  return geometry
}
