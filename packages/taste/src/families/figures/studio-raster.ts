import type { Point } from "./camera.js"
import { type Studio, type Faces, type Surface, stride } from "./studio-scene.js"
import type { Raster } from "./studio-png.js"
import { fail } from "./scene-read.js"

import { cross, unit as normalize } from "./mesh-math.js"
type Basis = { u: Point; v: Point; w: Point }
const camera: Basis = { u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1] }

function component(faces: Faces, i: number, direction: Point) {
  return faces[i]! * direction[0] + faces[i + 1]! * direction[1] + faces[i + 2]! * direction[2]
}

function extent(faces: Faces, { u, v }: Basis) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (let at = 0; at < faces.length; at += stride) {
    for (let i = at; i < at + 18; i += 6) {
      const x = component(faces, i, u),
        y = component(faces, i, v)
      x0 = Math.min(x, x0)
      x1 = Math.max(x, x1)
      y0 = Math.min(y, y0)
      y1 = Math.max(y, y1)
    }
  }
  return { x0, y0, x1, y1 }
}

function sweep(faces: Faces, basis: Basis, resolution: number) {
  const { u, v, w } = basis
  const { x0, x1, y0, y1 } = extent(faces, basis)
  const span = Math.max(x1 - x0, y1 - y0)
  if (!(span > 0)) return fail("parts", "the studio model has no visible extent")
  const scale =
      (resolution === 0
        ? Math.min(2100, Math.sqrt((2400000 * span) / Math.max(x1 - x0 === span ? y1 - y0 : x1 - x0, span / 2)))
        : resolution) / span,
    width = Math.max(1, Math.ceil((x1 - x0) * scale)),
    height = Math.max(1, Math.ceil((y1 - y0) * scale))
  const size = width * height
  const depth = new Float32Array(size).fill(-Infinity)
  const visible = basis === camera
  const ids = new Uint8Array(visible ? size : 0)
  const normals = new Float32Array(visible ? 3 * size : 0)
  let work = 0
  for (let a = 0; a < faces.length; a += stride) {
    const b = a + 6,
      c = b + 6,
      id = faces[c + 6]!
    const x = (component(faces, a, u) - x0) * scale - 0.5,
      y = (component(faces, a, v) - y0) * scale - 0.5,
      z = component(faces, a, w)
    const bx = (component(faces, b, u) - x0) * scale - 0.5,
      by = (component(faces, b, v) - y0) * scale - 0.5,
      bz = component(faces, b, w) - z
    const cx = (component(faces, c, u) - x0) * scale - 0.5,
      cy = (component(faces, c, v) - y0) * scale - 0.5,
      cz = component(faces, c, w) - z
    const dx = bx - x,
      dy = by - y,
      ex = cx - x,
      ey = cy - y
    const det = dx * ey - dy * ex
    if (Math.abs(det) < 1e-10) continue
    const left = Math.max(0, Math.ceil(Math.min(x, bx, cx))),
      right = Math.min(width - 1, Math.floor(Math.max(x, bx, cx)))
    const top = Math.max(0, Math.ceil(Math.min(y, by, cy))),
      bottom = Math.min(height - 1, Math.floor(Math.max(y, by, cy)))
    for (let row = top; row <= bottom; row++) {
      let start = left,
        end = right
      if (right - left > 12) {
        const first = dy !== 0 && (row - y) * (row - by) <= 0 ? x + (dx * (row - y)) / dy : Infinity
        const second = ey !== 0 && (row - y) * (row - cy) <= 0 ? x + (ex * (row - y)) / ey : Infinity
        const third = cy !== by && (row - by) * (row - cy) <= 0 ? bx + ((cx - bx) * (row - by)) / (cy - by) : Infinity
        start = Math.max(left, Math.floor(Math.min(first, second, third)))
        end = Math.min(
          right,
          Math.ceil(
            Math.max(
              first === Infinity ? -Infinity : first,
              second === Infinity ? -Infinity : second,
              third === Infinity ? -Infinity : third,
            ),
          ),
        )
      }
      work += Math.max(1, end - start + 2)
      if (work > 80_000_000) return fail("parts", "too many overlapping surfaces in this view. Remove hidden geometry")
      for (let col = start; col <= end; col++) {
        const s = ((col - x) * ey - (row - y) * ex) / det,
          t = ((row - y) * dx - (col - x) * dy) / det,
          r = 1 - s - t
        if (s < -1e-7 || t < -1e-7 || r < -1e-7) continue
        const d = z + s * bz + t * cz,
          i = row * width + col
        if (d <= depth[i]!) continue
        depth[i] = d
        if (!visible) continue
        ids[i] = id + 1
        const nx = r * faces[a + 3]! + s * faces[b + 3]! + t * faces[c + 3]!,
          ny = r * faces[a + 4]! + s * faces[b + 4]! + t * faces[c + 4]!,
          nz = r * faces[a + 5]! + s * faces[b + 5]! + t * faces[c + 5]!
        const inv = (nz < 0 ? -1 : 1) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
        normals[3 * i] = nx * inv
        normals[3 * i + 1] = ny * inv
        normals[3 * i + 2] = nz * inv
      }
    }
  }
  return { width, height, x0, y0, x1, y1, depth, ids, normals, scale }
}

type Pass = ReturnType<typeof sweep>

function shadows(faces: Faces, w: Point) {
  const u = normalize(cross(w, Math.abs(w[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]))
  const v = cross(u, w)
  const { x0, y0, depth, width, height, scale } = sweep(faces, { u, v, w }, 800)
  return (x: number, y: number, z: number, cos: number) => {
    const sx = Math.floor((x * u[0] + y * u[1] + z * u[2] - x0) * scale)
    const sy = Math.floor((x * v[0] + y * v[1] + z * v[2] - y0) * scale)
    const d = x * w[0] + y * w[1] + z * w[2] + (1.2 + 1.5 / Math.max(0.1, cos)) / scale
    let n = 0
    for (let j = Math.max(0, sy - 1); j <= Math.min(sy + 1, height - 1); j++)
      for (let k = Math.max(0, sx - 1); k <= Math.min(sx + 1, width - 1); k++) if (depth[j * width + k]! > d) n++
    return 1 - n / 9
  }
}

function ambient({ depth, width, height, scale }: Pass) {
  const taps = Array.from({ length: 10 }, (_, k) => {
    const radius = Math.max(2, Math.max(width, height) * 0.045 * ((k + 1) / 10) ** 2)
    const dx = Math.round(Math.cos(k * 2.4) * radius),
      dy = Math.round(Math.sin(k * 2.4) * radius)
    return { dx, dy, offset: dy * width + dx }
  })
  const range = Math.max(width, height) * 0.075
  return (x: number, y: number, i: number, nx: number, ny: number, nz: number) => {
    let sum = 0
    for (const { dx, dy, offset } of taps) {
      if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue
      const dz = (depth[i + offset]! - depth[i]!) * scale
      if (dz <= -range || dz >= range) continue
      const dot = nx * dx + ny * dy + nz * dz
      if (dot <= 0) continue
      const r = Math.sqrt(dx * dx + dy * dy + dz * dz)
      sum += Math.max(0, dot / r - 0.04) * Math.max(0, 1 - r / range)
    }
    return Math.max(0.24, 1 - sum * 0.2)
  }
}

const gamma = Uint8ClampedArray.from({ length: 8193 }, (_, i) => 255 * (i / 8192) ** (1 / 2.2))
const display = (value: number) => {
  const shoulder = value > 0.72 ? 1 - 0.28 / (1 + (value - 0.72) / 0.28) : value
  return gamma[Math.round(shoulder * 8192)]!
}

function shade(scene: Studio, pass: Pass, quick: boolean, sample: boolean) {
  const { width, height, ids, depth, normals, x0, y0, scale } = pass
  const output = new Uint8ClampedArray(width * height * 4)
  const light = normalize(scene.light)
  const [lx, ly, lz] = light
  const shadow = quick ? undefined : shadows(scene.faces, light)
  const occlusion = quick ? undefined : ambient(pass)
  const finishes = scene.surfaces.map(({ color, roughness, metalness, emission }: Surface) => {
    const rough = roughness * roughness
    const spread = 0.018 + 0.42 * rough
    return { color, metalness, emission, rough, spread, gloss: 1 / (0.16 + rough) }
  })
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      if (!ids[i]) continue
      if (sample && (x % 2 || y % 2)) {
        const ref = i - (x % 2) - (y % 2) * width
        if (
          ids[ref] === ids[i] &&
          Math.abs(normals[ref * 3]! - normals[i * 3]!) < 0.01 &&
          Math.abs(normals[ref * 3 + 1]! - normals[i * 3 + 1]!) < 0.01
        ) {
          for (let j = 0; j < 4; j++) output[i * 4 + j] = output[ref * 4 + j]!
          continue
        }
      }
      const { color, metalness, emission, rough, spread, gloss } = finishes[ids[i]! - 1]!
      const nx = normals[i * 3]!,
        ny = normals[i * 3 + 1]!,
        nz = normals[i * 3 + 2]!
      const rx = 2 * nx * nz,
        ry = 2 * ny * nz,
        rz = 2 * nz * nz - 1
      const cosine = Math.max(0, nx * lx + ny * ly + nz * lz)
      const key = cosine > 0 ? (shadow?.(x0 + (x + 0.5) / scale, y0 + (y + 0.5) / scale, depth[i]!, cosine) ?? 1) : 0
      const ao = occlusion?.(x, y, i, nx, ny, nz) ?? 1
      const diffuse = (0.28 - ny * 0.14 + 0.86 * key * cosine + 0.18 * Math.max(0, nx)) * (1 - metalness)
      const alignment = 1 - rx * lx - ry * ly - rz * lz
      const spec = (key * gloss) / (1 + (alignment / spread) ** 2)
      const across = (x - width / 2) / Math.max(width, height),
        down = (y - height / 2) / Math.max(width, height)
      const stripDistance = (rx - 0.85 + ry * 0.18 - rz * 0.32 + across * 0.24) / (0.09 + 0.45 * rough)
      const strip = 1 / (1 + (stripDistance * stripDistance) ** 2)
      const panel = 1 / (1 + ((rx + 0.26 + across * 1.5 + down * 0.54) / (0.22 + rough)) ** 2)
      const sky = 0.45 - 0.27 * ry + 0.22 * Math.tanh((-ry - 0.18) / (0.045 + rough))
      const bounce = 0.42 / (1 + ((ry - 0.68) / (0.12 + rough)) ** 2)
      const reflected =
        (sky * (0.7 + 0.8 * panel) + bounce + strip * (1.7 - rough) + spec) * (1 - 0.48 * rough) * (0.68 + 0.32 * key)
      const fresnel = (1 - nz) ** 5 * (1 - rough)
      const base = diffuse + reflected * metalness * (1 - fresnel)
      const white = reflected * (0.04 * (1 - metalness) * (1 - fresnel) + fresnel)
      for (let j = 0; j < 3; j++) {
        const c = color[j]!
        output[i * 4 + j] = display(scene.exposure * ((c * base + white) * ao + c * emission))
      }
      output[i * 4 + 3] = 255
    }
  }
  return { width, height, pixels: output }
}

export function reduce({ width, height, pixels }: Raster): Raster {
  const w = Math.ceil(width / 2),
    h = Math.ceil(height / 2),
    out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const i = (Math.min(2 * y + dy, height - 1) * width + Math.min(2 * x + dx, width - 1)) * 4
          const alpha = pixels[i + 3]!
          r += pixels[i]! * alpha
          g += pixels[i + 1]! * alpha
          b += pixels[i + 2]! * alpha
          a += alpha
        }
      const i = (y * w + x) * 4
      out[i] = r / (a || 1)
      out[i + 1] = g / (a || 1)
      out[i + 2] = b / (a || 1)
      out[i + 3] = a / 4
    }
  return { width: w, height: h, pixels: out }
}

function anchor(pass: Pass, id: number) {
  const { ids, width, x0, y0, scale } = pass
  let x = 0,
    y = 0,
    count = 0
  for (let i = 0; i < ids.length; i++)
    if (ids[i] === id) {
      x += i % width
      y += Math.floor(i / width)
      count++
    }
  if (!count) return undefined
  x /= count
  y /= count
  let best = Infinity,
    chosen = 0
  for (let i = 0; i < ids.length; i++)
    if (ids[i] === id) {
      const dist = (x - (i % width)) ** 2 + (y - Math.floor(i / width)) ** 2
      const edge = ids[i + 2] !== id || ids[i - 2] !== id || ids[i + 2 * width] !== id || ids[i - 2 * width] !== id
      const score = dist + (edge ? width * width : 0)
      if (score < best) {
        best = score
        chosen = i
      }
    }
  return [x0 + ((chosen % width) + 0.5) / scale, y0 + (Math.floor(chosen / width) + 0.5) / scale] as const
}

export function rasterize(scene: Studio, quality: "drag" | "view" | "print") {
  const pass = sweep(scene.faces, camera, quality === "drag" ? 380 : quality === "view" ? 800 : 0)
  const { x0, y0, x1, y1 } = pass
  const pins = scene.pins.flatMap(({ on }, at) => {
    const point = anchor(pass, scene.names.indexOf(on) + 1)
    return point ? [{ point, on, at }] : []
  })
  const bitmap = shade(scene, pass, quality === "drag", quality === "print")
  return {
    bitmap: quality === "print" ? reduce(bitmap) : bitmap,
    pins,
    low: [x0, y0] as const,
    high: [x1, y1] as const,
  }
}
