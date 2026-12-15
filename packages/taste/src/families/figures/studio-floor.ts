import { counts } from "../../tree/index.js"
import { type Camera, type Point, viewOf } from "./camera.js"
import { type Lens, groundBounds, groundThrough } from "./studio-lens.js"

const contactShadow = counts({
  reach: 0.3,
  core: 0.1,
  soft: 0.06,
  tight: 0.012,
  softDark: 0.75,
  coreDark: 1,
  blurRounds: 3,
  faint: 0.5,
  max: 255,
  channels: 4,
  alpha: 3,
  cast: 0.55,
  fade: 0.25,
  edgeOn: 1e-6,
})

type Lit = (x: number, y: number, z: number, cos: number, nx: number, ny: number, nz: number) => number

export type Bounds = { x0: number; y0: number; x1: number; y1: number }

type Footprint = Bounds & { width: number; height: number; scale: number; depth: Float32Array }

type Pass = Footprint & { ids: Uint32Array }

export function floorBasis(camera: Camera) {
  const { sinE, cosE } = viewOf(camera)
  return { u: [1, 0, 0] as Point, v: [0, sinE, cosE] as Point, direction: [0, cosE, -sinE] as Point }
}

export const cover = (a: Bounds, b: Bounds | undefined): Bounds =>
  b ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : a

function blur(field: Float32Array, width: number, height: number, radius: number) {
  const line = new Float32Array(Math.max(width, height))
  const run = (count: number, start: number, step: number) => {
    for (let k = 0; k < count; k++) line[k] = field[start + k * step]!
    let sum = 0
    for (let k = 0; k < radius && k < count; k++) sum += line[k]!
    for (let k = 0; k < count; k++) {
      if (k + radius < count) sum += line[k + radius]!
      if (k - radius - 1 >= 0) sum -= line[k - radius - 1]!
      field[start + k * step] = sum / (2 * radius + 1)
    }
  }
  for (let pass = 0; pass < contactShadow.blurRounds; pass++) {
    for (let row = 0; row < height; row++) run(width, row * width, 1)
    for (let col = 0; col < width; col++) run(height, col, width)
  }
}

export function contact(
  map: Footprint,
  camera: Camera,
  strength: number,
  key?: { light: Point; lit: Lit },
  lens?: Lens,
) {
  const { sinE, cosE } = viewOf(camera)
  if (sinE < contactShadow.edgeOn && !(lens && lens.distance !== Infinity)) return undefined
  let top = -Infinity
  for (const d of map.depth) if (d > top) top = d
  if (top === -Infinity) return undefined
  const ground = -top
  const span = Math.max(map.width, map.height)
  const reach = (contactShadow.reach * span) / map.scale
  const soft = Math.max(1, Math.round(contactShadow.soft * span)),
    tight = Math.max(1, Math.round(contactShadow.tight * span))
  const pad = Math.ceil(contactShadow.blurRounds * soft) + 1
  const width = map.width + 2 * pad,
    height = map.height + 2 * pad
  const wide = new Float32Array(width * height),
    near = new Float32Array(width * height)
  for (let row = 0; row < map.height; row++) {
    for (let col = 0; col < map.width; col++) {
      const lift = top - map.depth[row * map.width + col]!
      if (!(lift < reach)) continue
      const at = (row + pad) * width + col + pad
      wide[at] = (1 - lift / reach) ** 2
      near[at] = Math.max(0, 1 - lift / (contactShadow.core * reach)) ** 2
    }
  }
  blur(wide, width, height, soft)
  blur(near, width, height, tight)
  const shade = wide
  const facing = key ? key.light[2] * sinE - key.light[1] * cosE : 0
  const cast = (row: number, col: number, near: number) => {
    const fade = Math.min(1, near / (strength * contactShadow.fade))
    if (!key || facing <= 0 || !fade) return 0
    const x = map.x0 + (col - pad + 1 / 2) / map.scale,
      v = map.y0 + (row - pad + 1 / 2) / map.scale
    const lit = key.lit(x, v * sinE + top * cosE, v * cosE - top * sinE, facing, 0, -cosE, sinE)
    return fade * strength * contactShadow.cast * (1 - lit)
  }
  let left = width,
    right = -1,
    upper = height,
    lower = -1
  for (let row = 0, i = 0; row < height; row++) {
    for (let col = 0; col < width; col++, i++) {
      const touch = strength * (1 - (1 - contactShadow.softDark * wide[i]!) * (1 - contactShadow.coreDark * near[i]!))
      const value = 1 - (1 - touch) * (1 - cast(row, col, touch))
      shade[i] = value
      if (value * contactShadow.max < contactShadow.faint) continue
      left = Math.min(left, col)
      right = Math.max(right, col)
      upper = Math.min(upper, row)
      lower = Math.max(lower, row)
    }
  }
  if (right < 0) return undefined
  const across = (col: number) => map.x0 + (col - pad) / map.scale,
    along = (row: number) => map.y0 + (row - pad) / map.scale
  const through = lens && lens.distance !== Infinity ? groundThrough(lens, camera, ground) : undefined
  const plan = { x0: across(left), x1: across(right + 1), y0: along(upper), y1: along(lower + 1) }
  const bounds: Bounds | undefined = through
    ? groundBounds(lens!, camera, ground, plan)
    : {
        x0: plan.x0,
        x1: plan.x1,
        y0: plan.y0 * sinE - ground * cosE,
        y1: plan.y1 * sinE - ground * cosE,
      }
  if (!bounds) return undefined
  const paint = (pass: Pass, pixels: Uint8ClampedArray) => {
    for (let y = 0; y < pass.height; y++) paintRow(pass, pixels, y)
  }
  const paintRow = (pass: Pass, pixels: Uint8ClampedArray, y: number) => {
    let i = y * pass.width
    const screenY = pass.y0 + (y + 1 / 2) / pass.scale
    const depth = (ground + screenY * cosE) / sinE
    const straight = (screenY * sinE + depth * cosE - map.y0) * map.scale - 1 / 2 + pad
    for (let x = 0; x < pass.width; x++, i++) {
      if (pass.ids[i]) continue
      const spot = through?.(pass.x0 + (x + 1 / 2) / pass.scale, screenY)
      if (through && !spot) continue
      const row = spot ? (spot[1] - map.y0) * map.scale - 1 / 2 + pad : straight
      const r = Math.floor(row),
        fy = row - r
      if (r < 0 || r + 1 >= height) continue
      const col = ((spot ? spot[0] : pass.x0 + (x + 1 / 2) / pass.scale) - map.x0) * map.scale - 1 / 2 + pad
      const c = Math.floor(col),
        fx = col - c
      if (c < 0 || c + 1 >= width) continue
      const at = r * width + c
      const value =
        (shade[at]! * (1 - fx) + shade[at + 1]! * fx) * (1 - fy) +
        (shade[at + width]! * (1 - fx) + shade[at + width + 1]! * fx) * fy
      const start = i * contactShadow.channels
      const alpha = pixels[start + contactShadow.alpha]!
      const combined = alpha + value * (contactShadow.max - alpha)
      if (alpha && combined > alpha) {
        for (let j = 0; j < contactShadow.alpha; j++) pixels[start + j] = (pixels[start + j]! * alpha) / combined
      }
      pixels[start + contactShadow.alpha] = combined
    }
  }
  return { bounds, paint }
}
