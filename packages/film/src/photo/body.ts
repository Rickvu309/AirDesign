import { Vector2 } from "three"
import { radians } from "../pose/numbers.js"
import { cushionOf } from "./cushion.js"
import { cells, distanceInside } from "./distance.js"
import { spreadOut } from "./spread.js"

export type Form = "flat" | "turned" | "soft"

type Row = { readonly middle: number; readonly half: number }
type Face = { readonly height: Float32Array; readonly rim: Float32Array }
export type Body = Face & {
  readonly form: Form
  readonly back: Face
  readonly rows: readonly (Row | null)[]
  readonly deep: number
}

const unit = 2 / cells
const bevel = 5
const smoothRows = 20

function rowsOf(mask: Uint8Array): (Row | null)[] {
  return Array.from({ length: cells }, (_, y) => {
    const row = mask.subarray(y * cells, (y + 1) * cells)
    const from = row.indexOf(1)
    const to = row.lastIndexOf(1) + 1
    return from < 0 ? null : { middle: (from + to) / 2, half: (to - from) / 2 }
  })
}

function evened(rows: readonly (Row | null)[]): (Row | null)[] {
  return rows.map((row, y) => {
    if (row === null) return null
    let [middle, half, all] = [0, 0, 0]
    for (let step = -smoothRows; step <= smoothRows; step++) {
      const near = rows[y + step] ?? null
      if (near === null || Math.abs(near.half - row.half) >= 2 + Math.abs(step) * 0.45) continue
      const weight = Math.exp(-(step * step) / 140)
      middle += near.middle * weight
      half += near.half * weight
      all += weight
    }
    return { middle: middle / all, half: half / all }
  })
}

export const mostHoled = 0.02

export function holed(mask: Uint8Array): number {
  const reached = new Uint8Array(mask.length)
  const waiting = [0]
  let outside = 0
  while (waiting.length > 0) {
    const at = waiting.pop()!
    if (reached[at] || mask[at]) continue
    reached[at] = 1
    outside++
    const x = at % cells
    if (x > 0) waiting.push(at - 1)
    if (x < cells - 1) waiting.push(at + 1)
    if (at >= cells) waiting.push(at - cells)
    if (at < cells * (cells - 1)) waiting.push(at + cells)
  }
  const filled = mask.reduce((sum, is) => sum + is, 0)
  return (mask.length - outside - filled) / filled
}

function mirroredShare(mask: Uint8Array): number {
  const rows = rowsOf(mask).filter((row) => row !== null)
  const left = Math.min(...rows.map(({ middle, half }) => middle - half))
  const right = Math.max(...rows.map(({ middle, half }) => middle + half))
  let [both, either] = [0, 0]
  for (let y = 0; y < cells; y++)
    for (let x = left; x < right; x++) {
      const [here, there] = [mask[y * cells + x]!, mask[y * cells + left + right - 1 - x]!]
      both += here & there
      either += here | there
    }
  return both / Math.max(1, either)
}

export const facesUs = (mask: Uint8Array): boolean => mirroredShare(mask) > 0.825

const touching = 1.5

function straightest(inside: Float32Array): number {
  const rim: Vector2[] = []
  for (const [at, far] of inside.entries())
    if (far > 0 && far < 1.5) rim.push(new Vector2(at % cells, Math.floor(at / cells)))
  let most = 0
  for (let degrees = 0; degrees < 360; degrees++) {
    const way = new Vector2(Math.cos(degrees * radians), Math.sin(degrees * radians))
    const outs = rim.map((point) => point.dot(way))
    const furthest = outs.reduce((top, out) => Math.max(top, out), -Infinity)
    most = Math.max(most, outs.filter((out) => out > furthest - touching).length)
  }
  return most
}

function rounded(mask: Uint8Array, filled: number): boolean {
  const inside = distanceInside(mask)
  const deepest = inside.reduce((most, far) => Math.max(most, far), 0)
  return (Math.PI * deepest * deepest) / filled > 0.5 && straightest(inside) < deepest * 0.84
}

export function formOf(mask: Uint8Array): Form {
  const found = rowsOf(mask)
  const rows = found.filter((row) => row !== null)
  const filled = mask.reduce((sum, is) => sum + is, 0)
  if (rows.length === 0 || holed(mask) > mostHoled) return "flat"
  if (rounded(mask, filled)) return "soft"
  const across = 2 * Math.max(...rows.map(({ half }) => half))
  const middle = rows.map((row) => row.middle).sort((a, b) => a - b)[rows.length >> 1]!
  const drift = rows.reduce((sum, row) => sum + Math.abs(row.middle - middle), 0) / rows.length / across
  const tall = rows.length / across
  const full = filled / (across * rows.length)
  const [left, right] = [middle - across / 2, middle + across / 2]
  const under = (share: number) => {
    const x = Math.round(left + (right - left) * share)
    for (let y = cells - 1; y >= 0; y--) if (mask[y * cells + x]) return y
    return 0
  }
  const [near, far] = [under(0.06), under(0.94)]
  const sag = under(0.5) - (near + far) / 2
  const hangs = under(0.5) - (under(0.2) + under(0.8)) / 2
  const bowed = sag > 0.02 * across && hangs > 0.25 * sag
  const barred = sag > 0.2 * across && hangs > 0.8 * sag && sag - hangs < 0.01 * across
  const even = drift < 0.035 && tall > 0.8 && Math.abs(near - far) / across < 0.05
  return even && !barred && (bowed || (tall > 1.7 && full < 0.88)) ? "turned" : "flat"
}

const widths = [3, 4.5, 7, 10, 15, 22, 33, 50, 75]
const slimmer = 4

function coreOf(inside: Float32Array, width: number): Uint8Array | null {
  const core = new Uint8Array(inside.length)
  let found = false
  for (let at = 0; at < core.length; at++)
    if (inside[at]! >= width) found = true
    else core[at] = 1
  return found ? core : null
}

function widened(breadth: Float32Array, own: Float32Array, reach: Float32Array, width: number) {
  const [least, far] = [width / slimmer, width * 1.5]
  for (let at = 0; at < own.length; at++)
    if (own[at]! >= least && reach[at]! < far && breadth[at]! < width) breadth[at] = width
}

function breadthOf(mask: Uint8Array, inside: Float32Array): Float32Array {
  const own = Float32Array.from(mask, (is) => (is ? 1.5 : 0))
  const near: { readonly width: number; readonly reach: Float32Array }[] = []
  for (const width of widths) {
    const core = coreOf(inside, width)
    if (core === null) break
    const reach = distanceInside(core)
    near.push({ width, reach })
    for (let at = 0; at < own.length; at++) if (mask[at] && reach[at]! < width) own[at] = width
  }
  const breadth = Float32Array.from(own)
  for (const { width, reach } of near) widened(breadth, own, reach, width)
  return spreadOut(breadth, mask, { coarse: 4, rounds: 5 })
}

type Shape = { readonly mask: Uint8Array; readonly inside: Float32Array; readonly thick: number }
type Relief = (at: number) => number

const curved = 1.5

function curvedBack({ mask, inside }: Shape, deep: Float32Array): Face {
  const height = deep.map((half, at) => {
    const off = mask[at] ? 1 - Math.min(1, (inside[at]! * unit) / Math.max(1e-6, half * curved)) : 1
    return half - half * curved * (1 - Math.sqrt(1 - off * off))
  })
  return { height, rim: deep.map((half) => half * (1 - curved)) }
}

function flatOf(shape: Shape, relief: Relief, faced: boolean) {
  const { mask, inside, thick } = shape
  const deep = breadthOf(mask, inside).map((wide) => Math.min(thick, wide * unit))
  const edge = deep.map((half) => Math.min(half * 0.5, bevel * unit))
  const height = deep.map((half, at) => {
    if (!mask[at]) return half
    const off = 1 - Math.min(1, (inside[at]! * unit) / Math.max(1e-6, edge[at]!))
    const inner = Math.min(1, inside[at]! / 40)
    return half - edge[at]! * (1 - Math.sqrt(1 - off * off)) + relief(at) * half * inner
  })
  const front = { height, rim: deep.map((half, at) => half - edge[at]!) }
  return { ...front, back: faced ? front : curvedBack(shape, deep) }
}

function turnedOf({ mask }: Shape, rows: readonly (Row | null)[]) {
  return Float32Array.from(mask, (is, at) => {
    const row = rows[Math.floor(at / cells)]
    if (!is || row == null) return 0
    const off = (at % cells) + 0.5 - row.middle
    return Math.sqrt(Math.max(0, row.half * row.half - off * off)) * unit
  })
}

export function bodyOf(shape: Shape, form: Form, relief: Relief): Body {
  const { mask, inside, thick } = shape
  const rows = evened(rowsOf(mask))
  const deepest = inside.reduce((most, far) => Math.max(most, far), 0) * unit
  const none = new Float32Array(cells * cells)
  const even = (height: Float32Array) => ({ height, rim: none, back: { height, rim: none } })
  const { height, rim, back } =
    form === "flat"
      ? flatOf(shape, relief, facesUs(mask))
      : form === "turned"
        ? even(turnedOf(shape, rows))
        : even(cushionOf(mask, inside).map((full) => full * Math.min(thick, deepest)))
  const deep = height.reduce((most, high, at) => (mask[at] ? Math.max(most, high) : most), 0)
  return { form, height, rim, back, rows, deep }
}
