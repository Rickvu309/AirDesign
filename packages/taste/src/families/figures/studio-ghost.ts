import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { partAt, surfaceAt } from "./studio-anchors.js"
import { pixel } from "./studio-depth.js"

const look = counts({
  open: 1,
  veil: 0.18,
  floor: 0.82,
  form: 0.18,
  line: 0.96,
  inner: 0.34,
  meet: 0.18,
  crease: 0.8,
  fold: 0.62,
  reach: 120,
  inkRed: 0.02,
  inkGreen: 0.018,
  inkBlue: 0.016,
})

type Shell = { readonly transmission: number; readonly ghost?: number; readonly color: Point }
type Display = (rgb: Float64Array, output: Uint8ClampedArray, at: number) => void

export function seeThrough(surfaces: readonly Shell[]): Float32Array | undefined {
  if (!surfaces.some((surface) => surface.transmission > 0 || surface.ghost !== undefined)) return undefined
  return Float32Array.from(surfaces, (surface) => (surface.ghost !== undefined ? look.open : surface.transmission))
}

export function showsThrough(surface: Shell | undefined): boolean {
  return surface !== undefined && (surface.ghost !== undefined || surface.transmission > 0)
}

export function ghostPainter(
  surfaces: readonly Shell[],
  front: Uint32Array,
  normals: Float32Array,
  width: number,
  height: number,
  light: Point,
  display: Display,
) {
  if (!surfaces.some((surface) => surface.ghost !== undefined)) return undefined
  const rgb = new Float64Array(pixel.rgb)
  const ink = [look.inkRed, look.inkGreen, look.inkBlue]
  const edgeAt = (i: number, x: number, y: number, part: number) => {
    const p = i * pixel.rgb
    const nx = normals[p]!,
      ny = normals[p + 1]!,
      nz = normals[p + 2]!
    let edge = 0
    const at = (dx: number, dy: number) => {
      const x2 = x + dx,
        y2 = y + dy
      if (x2 < 0 || y2 < 0 || x2 >= width || y2 >= height) return -1
      return i + dy * width + dx
    }
    const outside = (n: number) => n < 0 || partAt(front[n]!) !== part
    const hole = (dx: number, dy: number) => {
      for (let k = 2; k <= look.reach; k++) {
        const m = at(dx * k, dy * k)
        if (m < 0) return false
        if (front[m] && partAt(front[m]) === part) return true
      }
      return false
    }
    const weigh = (dx: number, dy: number) => {
      const n = at(dx, dy)
      if (outside(n)) {
        edge = Math.max(edge, hole(dx, dy) ? look.meet : look.line)
        return
      }
      if (outside(at(dx * 2, dy * 2)) && !hole(dx, dy)) edge = Math.max(edge, look.inner)
      const q = n * pixel.rgb
      const dot = nx * normals[q]! + ny * normals[q + 1]! + nz * normals[q + 2]!
      if (dot < look.fold) edge = Math.max(edge, look.crease)
    }
    weigh(-1, 0)
    weigh(1, 0)
    weigh(0, -1)
    weigh(0, 1)
    return edge
  }
  return (output: Uint8ClampedArray, i: number, x: number, y: number, behind: Float64Array, covered: boolean) => {
    const id = front[i]!
    if (!id) return false
    const part = partAt(id)
    const surface = surfaces[surfaceAt(id)]
    const strength = surface?.ghost
    if (strength === undefined || !surface) return false
    const p = i * pixel.rgb
    const shade =
      look.floor +
      look.form * Math.max(0, normals[p]! * light[0] + normals[p + 1]! * light[1] + normals[p + 2]! * light[2])
    const tint = Math.min(look.open, strength)
    const veil = covered ? tint * look.veil : 0
    const color = surface.color
    for (let j = 0; j < pixel.rgb; j++) {
      const wash = color[j]! * shade
      rgb[j] = covered ? behind[j]! * (look.open - veil) + wash * veil : wash
    }
    const edge = covered ? Math.min(edgeAt(i, x, y, part), look.meet) : edgeAt(i, x, y, part)
    if (edge > 0) for (let j = 0; j < pixel.rgb; j++) rgb[j] = rgb[j]! * (look.open - edge) + ink[j]! * edge
    const at = i * pixel.channels
    display(rgb, output, at)
    output[at + pixel.alpha] = pixel.max
    return true
  }
}
