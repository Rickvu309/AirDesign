import { BlockPropertyError, counts, quote } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { place } from "./scene.js"
import { exact, fail, isRecord } from "./scene-read.js"

const hatch = counts({
  center: 0.5,
  flat: 1e-9,
  max: 255,
  perSpan: 64,
  inkPart: 0.16,
  rgb: 3,
  corners: 3,
  light: 0.42,
  darken: 0.28,
  lighten: 0.5,
  matte: 0.62,
  red: 0.2126,
  green: 0.7152,
  blue: 0.0722,
})

export type Cut = {
  readonly normal: Point
  readonly offset: number
  readonly whole: Uint8Array
  readonly facing?: Point
}
export type SectionSpec = { readonly at: Point; readonly toward: Point; readonly whole: readonly string[] }

export function readSection(raw: unknown, names: readonly string[]): SectionSpec | undefined {
  if (raw === undefined || (isRecord(raw) && Object.keys(raw).length === 0)) return undefined
  if (!isRecord(raw)) return fail("studio", "section is { at: [x, y, z], toward: [x, y, z], whole: [names] }")
  exact(raw, "studio", ["at", "toward", "whole"], "section takes at, toward and whole")
  const read = (value: unknown, where: string) => {
    try {
      return place(value, where)
    } catch (error) {
      if (error instanceof BlockPropertyError) throw new BlockPropertyError("studio", error.message)
      throw error
    }
  }
  const at = raw.at === undefined ? ([0, 0, 0] as const) : read(raw.at, "section at")
  const toward = read(raw.toward, "section toward")
  if (!Math.hypot(...toward))
    return fail("studio", "section toward points into the half it removes, so it cannot be [0, 0, 0]")
  const whole = raw.whole === undefined ? [] : raw.whole
  if (!Array.isArray(whole)) return fail("studio", "section whole is a list of part or group names left uncut")
  for (const name of whole)
    if (typeof name !== "string" || !names.includes(name))
      return fail("studio", `section whole names parts or groups; ${quote(String(name))} is neither`)
  return { at, toward, whole: whole as string[] }
}

export function planeOf(
  { at, toward, whole }: SectionSpec,
  screen: (v: Point) => Point,
  uncut: (name: string) => boolean,
  names: readonly string[],
): Cut {
  const zero = screen([0, 0, 0])
  const direction = screen(toward)
  const raw: Point = [direction[0] - zero[0], direction[1] - zero[1], direction[2] - zero[2]]
  const size = Math.hypot(...raw)
  const normal: Point = [raw[0] / size, raw[1] / size, raw[2] / size]
  const p = screen(at)
  return {
    normal,
    offset: normal[0] * p[0] + normal[1] * p[1] + normal[2] * p[2],
    whole: Uint8Array.from(names, (name) => (whole.length && uncut(name) ? 1 : 0)),
  }
}

export function clipper(cut: Cut, u: Point, v: Point, w: Point, x0: number, y0: number, scale: number) {
  const along = (axis: Point) => cut.normal[0] * axis[0] + cut.normal[1] * axis[1] + cut.normal[2] * axis[2]
  const a = along(u) / scale,
    b = along(v) / scale,
    c = along(w)
  const k = cut.offset - along(u) * (x0 + hatch.center / scale) - along(v) * (y0 + hatch.center / scale)
  return {
    a,
    b,
    c,
    k,
    depthAt: (col: number, row: number) => (Math.abs(c) > hatch.flat ? (k - a * col - b * row) / c : undefined),
  }
}

export const matte = <
  T extends { color: Point; metalness: number; roughness: number; coat: number; transmission: number },
>(
  paint: T,
): T => ({
  ...paint,
  metalness: 0,
  coat: 0,
  transmission: 0,
  roughness: Math.max(paint.roughness, hatch.matte),
})

export function hatching(span: number, scale: number) {
  const pitch = span / hatch.perSpan
  const half = (pitch * hatch.inkPart * scale) / 2
  return (wx: number, wy: number, part: number) => {
    const s = (part % 2 ? wx - wy : wx + wy) * Math.SQRT1_2
    const off = Math.abs(s - Math.round(s / pitch) * pitch) * scale
    return Math.min(1, Math.max(0, half + hatch.center - off))
  }
}

export function ink(pixels: Uint8ClampedArray, at: number, cover: number) {
  if (!cover) return
  const light =
    (hatch.red * pixels[at]! + hatch.green * pixels[at + 1]! + hatch.blue * pixels[at + 2]!) / hatch.max > hatch.light
  for (let j = 0; j < hatch.rgb; j++) {
    const value = pixels[at + j]!
    const target = light ? value * hatch.darken : value + (hatch.max - value) * hatch.lighten
    pixels[at + j] = value + (target - value) * cover
  }
}

export function capped(
  { caps, depth, normals, width }: { caps: Uint8Array; depth: Float32Array; normals: Float32Array; width: number },
  plane: ReturnType<typeof clipper>,
  normal: Point,
) {
  const sign = normal[2] < 0 ? -1 : 1
  for (let i = 0; i < caps.length; i++) {
    if (!caps[i]) continue
    const d = plane.depthAt(i % width, Math.floor(i / width))
    if (d !== undefined) depth[i] = d
    normals[hatch.rgb * i] = normal[0] * sign
    normals[hatch.rgb * i + 1] = normal[1] * sign
    normals[hatch.rgb * i + 2] = normal[2] * sign
  }
}

export function kept(
  faces: Float64Array,
  first: number,
  step: number,
  { normal, offset }: Cut,
  take: (x: number, y: number, z: number) => void,
) {
  const sideOf = (i: number) => normal[0] * faces[i]! + normal[1] * faces[i + 1]! + normal[2] * faces[i + 2]! - offset
  for (let at = 0; at < hatch.corners; at++) {
    const i = first + at * step,
      j = first + ((at + 1) % hatch.corners) * step
    const a = sideOf(i),
      b = sideOf(j)
    if (a <= 0) take(faces[i]!, faces[i + 1]!, faces[i + 2]!)
    if (a > 0 === b > 0) continue
    const t = a / (a - b)
    take(
      faces[i]! + (faces[j]! - faces[i]!) * t,
      faces[i + 1]! + (faces[j + 1]! - faces[i + 1]!) * t,
      faces[i + 2]! + (faces[j + 2]! - faces[i + 2]!) * t,
    )
  }
}

export const gone = (faces: Float64Array, i: number, { normal, offset }: Cut) =>
  normal[0] * faces[i]! + normal[1] * faces[i + 1]! + normal[2] * faces[i + 2]! > offset
