import { cross, unit as normalize } from "./mesh-math.js"
import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { type Studio, type Faces, type Surface, stride } from "./studio-scene.js"
import type { Raster } from "./studio-png.js"
import { fail } from "./scene-read.js"

const layout = counts({ id: 18, vertex: 6, nx: 3, ny: 4, nz: 5 })

const pixelCenter = 1 / 2
const sampling = counts({
  maxSide: 2100,
  pixels: 2400000,
  minArea: 1e-10,
  clipAfter: 12,
  steps: 80_000_000,
  slack: 1e-7,
  parallel: 0.95,
  preview: 800,
  sameNormal: 0.01,
  drag: 380,
})

const shadowMap = counts({ bias: 1.2, slope: 1.5, minimumCos: 0.1, taps: 9 })

const ambientLight = counts({ taps: 10, reach: 0.045, angle: 2.4, range: 0.075, bias: 0.04, floor: 0.24, gain: 0.2 })

const transfer = counts({ entries: 8193, levels: 8192, gamma: 2.2, knee: 0.72, headroom: 0.28 })

const finish = counts({ mirror: 0.018, blur: 0.42, specular: 0.16 })

const diffuser = counts({ ambient: 0.28, up: 0.14, key: 0.86, rim: 0.18 })

const stripLight = counts({ position: 0.85, tilt: 0.18, depth: 0.32, drift: 0.24, spread: 0.09, blur: 0.45 })

const panelLight = counts({ position: 0.26, across: 1.5, down: 0.54, spread: 0.22 })

const skyLight = counts({ ambient: 0.45, falloff: 0.27, contrast: 0.22, horizon: 0.18, softness: 0.045 })

const reflector = counts({ gain: 0.42, position: 0.68, spread: 0.12 })

const reflection = counts({
  sky: 0.7,
  panel: 0.8,
  strip: 1.7,
  matte: 0.48,
  ambient: 0.68,
  key: 0.32,
  fresnelPower: 5,
  dielectric: 0.04,
})

const pixel = counts({ channels: 4, alpha: 3, rgb: 3, max: 255 })

type Basis = { u: Point; v: Point; direction: Point }
const camera: Basis = { u: [1, 0, 0], v: [0, 1, 0], direction: [0, 0, 1] }

function component(faces: Faces, i: number, direction: Point) {
  return faces[i]! * direction[0] + faces[i + 1]! * direction[1] + faces[i + 2]! * direction[2]
}

function extent(faces: Faces, { u, v }: Basis) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (let at = 0; at < faces.length; at += stride) {
    for (let i = at; i < at + layout.id; i += layout.vertex) {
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
  const { u, v, direction: w } = basis
  const { x0, x1, y0, y1 } = extent(faces, basis)
  const span = Math.max(x1 - x0, y1 - y0)
  if (!(span > 0)) return fail("parts", "the studio model has no visible extent")
  const scale =
      (resolution === 0
        ? Math.min(
            sampling.maxSide,
            Math.sqrt((sampling.pixels * span) / Math.max(Math.min(x1 - x0, y1 - y0), span / 2)),
          )
        : resolution) / span,
    width = Math.max(1, Math.ceil((x1 - x0) * scale)),
    height = Math.max(1, Math.ceil((y1 - y0) * scale))
  const sampleCount = width * height
  const depth = new Float32Array(sampleCount).fill(-Infinity)
  const visible = basis === camera
  const ids = new Uint8Array(visible ? sampleCount : 0)
  const normals = new Float32Array(visible ? pixel.rgb * sampleCount : 0)
  let work = 0
  for (let a = 0; a < faces.length; a += stride) {
    const b = a + layout.vertex,
      c = b + layout.vertex,
      id = faces[c + layout.vertex]!
    const x = (component(faces, a, u) - x0) * scale - pixelCenter,
      y = (component(faces, a, v) - y0) * scale - pixelCenter,
      z = component(faces, a, w)
    const bx = (component(faces, b, u) - x0) * scale - pixelCenter,
      by = (component(faces, b, v) - y0) * scale - pixelCenter,
      bz = component(faces, b, w) - z
    const cx = (component(faces, c, u) - x0) * scale - pixelCenter,
      cy = (component(faces, c, v) - y0) * scale - pixelCenter,
      cz = component(faces, c, w) - z
    const dx = bx - x,
      dy = by - y,
      ex = cx - x,
      ey = cy - y
    const det = dx * ey - dy * ex
    if (Math.abs(det) < sampling.minArea) continue
    const left = Math.max(0, Math.ceil(Math.min(x, bx, cx))),
      right = Math.min(width - 1, Math.floor(Math.max(x, bx, cx)))
    const top = Math.max(0, Math.ceil(Math.min(y, by, cy))),
      bottom = Math.min(height - 1, Math.floor(Math.max(y, by, cy)))
    for (let row = top; row <= bottom; row++) {
      let start = left,
        end = right
      if (right - left > sampling.clipAfter) {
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
      if (work > sampling.steps)
        return fail("parts", "too many overlapping surfaces in this view. Remove hidden geometry")
      for (let col = start; col <= end; col++) {
        const s = ((col - x) * ey - (row - y) * ex) / det,
          t = ((row - y) * dx - (col - x) * dy) / det,
          r = 1 - s - t
        if (s < -sampling.slack || t < -sampling.slack || r < -sampling.slack) continue
        const d = z + s * bz + t * cz,
          i = row * width + col
        if (d <= depth[i]!) continue
        depth[i] = d
        if (!visible) continue
        ids[i] = id + 1
        const nx = r * faces[a + layout.nx]! + s * faces[b + layout.nx]! + t * faces[c + layout.nx]!,
          ny = r * faces[a + layout.ny]! + s * faces[b + layout.ny]! + t * faces[c + layout.ny]!,
          nz = r * faces[a + layout.nz]! + s * faces[b + layout.nz]! + t * faces[c + layout.nz]!
        const inv = (nz < 0 ? -1 : 1) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
        normals[pixel.rgb * i] = nx * inv
        normals[pixel.rgb * i + 1] = ny * inv
        normals[pixel.rgb * i + 2] = nz * inv
      }
    }
  }
  return { width, height, x0, y0, x1, y1, depth, ids, normals, scale }
}

type Pass = ReturnType<typeof sweep>

function shadows(faces: Faces, w: Point) {
  const u = normalize(cross(w, Math.abs(w[1]) > sampling.parallel ? [1, 0, 0] : [0, 1, 0]))
  const v = cross(u, w)
  const { x0, y0, depth, width, height, scale } = sweep(faces, { u, v, direction: w }, sampling.preview)
  return (x: number, y: number, z: number, cos: number) => {
    const sx = Math.floor((x * u[0] + y * u[1] + z * u[2] - x0) * scale)
    const sy = Math.floor((x * v[0] + y * v[1] + z * v[2] - y0) * scale)
    const d =
      x * w[0] + y * w[1] + z * w[2] + (shadowMap.bias + shadowMap.slope / Math.max(shadowMap.minimumCos, cos)) / scale
    let n = 0
    for (let j = Math.max(0, sy - 1); j <= Math.min(sy + 1, height - 1); j++)
      for (let k = Math.max(0, sx - 1); k <= Math.min(sx + 1, width - 1); k++) if (depth[j * width + k]! > d) n++
    return 1 - n / shadowMap.taps
  }
}

function ambient({ depth, width, height, scale }: Pass) {
  const extent = Math.max(width, height)
  const taps = Array.from({ length: ambientLight.taps }, (_, k) => {
    const radius = Math.max(2, extent * ambientLight.reach * ((k + 1) / ambientLight.taps) ** 2)
    const dx = Math.round(Math.cos(k * ambientLight.angle) * radius),
      dy = Math.round(Math.sin(k * ambientLight.angle) * radius)
    return { dx, dy, offset: dy * width + dx }
  })
  const range = extent * ambientLight.range
  return (x: number, y: number, i: number, nx: number, ny: number, nz: number) => {
    let sum = 0
    for (const { dx, dy, offset } of taps) {
      if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue
      const dz = (depth[i + offset]! - depth[i]!) * scale
      if (dz <= -range || dz >= range) continue
      const dot = nx * dx + ny * dy + nz * dz
      if (dot <= 0) continue
      const r = Math.sqrt(dx * dx + dy * dy + dz * dz)
      sum += Math.max(0, dot / r - ambientLight.bias) * Math.max(0, 1 - r / range)
    }
    return Math.max(ambientLight.floor, 1 - sum * ambientLight.gain)
  }
}

const reciprocal = (denominator: number) => 1 / denominator
const lobe = (distance: number) => reciprocal(1 + distance * distance)

const gamma = Uint8ClampedArray.from(
  { length: transfer.entries },
  (_, i) => pixel.max * (i / transfer.levels) ** reciprocal(transfer.gamma),
)
const display = (value: number) => {
  const shoulder =
    value > transfer.knee ? 1 - transfer.headroom * reciprocal(1 + (value - transfer.knee) / transfer.headroom) : value
  return gamma[Math.round(shoulder * transfer.levels)]!
}

function shade(scene: Studio, pass: Pass, quick: boolean, sample: boolean) {
  const { width, height, ids, depth, normals, x0, y0, scale } = pass
  const output = new Uint8ClampedArray(width * height * pixel.channels)
  const light = normalize(scene.light)
  const [lx, ly, lz] = light
  const shadow = quick ? undefined : shadows(scene.faces, light)
  const occlusion = quick ? undefined : ambient(pass)
  const finishes = scene.surfaces.map(({ color, roughness, metalness, emission }: Surface) => {
    const rough = roughness * roughness
    const spread = finish.mirror + finish.blur * rough
    return { color, metalness, emission, rough, spread, gloss: reciprocal(finish.specular + rough) }
  })
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      if (!ids[i]) continue
      if (sample && (x % 2 || y % 2)) {
        const ref = i - (x % 2) - (y % 2) * width
        if (
          ids[ref] === ids[i] &&
          Math.abs(normals[ref * pixel.rgb]! - normals[i * pixel.rgb]!) < sampling.sameNormal &&
          Math.abs(normals[ref * pixel.rgb + 1]! - normals[i * pixel.rgb + 1]!) < sampling.sameNormal
        ) {
          for (let j = 0; j < pixel.channels; j++) output[i * pixel.channels + j] = output[ref * pixel.channels + j]!
          continue
        }
      }
      const { color, metalness, emission, rough, spread, gloss } = finishes[ids[i]! - 1]!
      const nx = normals[i * pixel.rgb]!,
        ny = normals[i * pixel.rgb + 1]!,
        nz = normals[i * pixel.rgb + 2]!
      const rx = 2 * nx * nz,
        ry = 2 * ny * nz,
        rz = 2 * nz * nz - 1
      const cosine = Math.max(0, nx * lx + ny * ly + nz * lz)
      const key =
        cosine > 0
          ? (shadow?.(x0 + (x + pixelCenter) / scale, y0 + (y + pixelCenter) / scale, depth[i]!, cosine) ?? 1)
          : 0
      const ao = occlusion?.(x, y, i, nx, ny, nz) ?? 1
      const diffuse =
        (diffuser.ambient - ny * diffuser.up + diffuser.key * key * cosine + diffuser.rim * Math.max(0, nx)) *
        (1 - metalness)
      const alignment = 1 - rx * lx - ry * ly - rz * lz
      const spec = (key * gloss) / (1 + (alignment / spread) ** 2)
      const across = (x - width / 2) / Math.max(width, height),
        down = (y - height / 2) / Math.max(width, height)
      const stripDistance =
        (rx - stripLight.position + ry * stripLight.tilt - rz * stripLight.depth + across * stripLight.drift) /
        (stripLight.spread + stripLight.blur * rough)
      const strip = lobe(stripDistance * stripDistance)
      const panel = lobe(
        (rx + panelLight.position + across * panelLight.across + down * panelLight.down) / (panelLight.spread + rough),
      )
      const sky =
        skyLight.ambient -
        skyLight.falloff * ry +
        skyLight.contrast * Math.tanh((-ry - skyLight.horizon) / (skyLight.softness + rough))
      const bounce = reflector.gain * lobe((ry - reflector.position) / (reflector.spread + rough))
      const reflected =
        (sky * (reflection.sky + reflection.panel * panel) + bounce + strip * (reflection.strip - rough) + spec) *
        (1 - reflection.matte * rough) *
        (reflection.ambient + reflection.key * key)
      const fresnel = (1 - nz) ** reflection.fresnelPower * (1 - rough)
      const base = diffuse + reflected * metalness * (1 - fresnel)
      const white = reflected * (reflection.dielectric * (1 - metalness) * (1 - fresnel) + fresnel)
      for (let j = 0; j < pixel.rgb; j++) {
        const c = color[j]!
        output[i * pixel.channels + j] = display(scene.exposure * ((c * base + white) * ao + c * emission))
      }
      output[i * pixel.channels + pixel.alpha] = pixel.max
    }
  }
  return { width, height, pixels: output }
}

export function reduce({ width, height, pixels }: Raster): Raster {
  const w = Math.ceil(width / 2),
    h = Math.ceil(height / 2),
    out = new Uint8ClampedArray(w * h * pixel.channels)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const i = (Math.min(2 * y + dy, height - 1) * width + Math.min(2 * x + dx, width - 1)) * pixel.channels
          const alpha = pixels[i + pixel.alpha]!
          r += pixels[i]! * alpha
          g += pixels[i + 1]! * alpha
          b += pixels[i + 2]! * alpha
          a += alpha
        }
      const i = (y * w + x) * pixel.channels
      out[i] = r / (a || 1)
      out[i + 1] = g / (a || 1)
      out[i + 2] = b / (a || 1)
      out[i + pixel.alpha] = a / pixel.channels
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
  return [
    x0 + ((chosen % width) + pixelCenter) / scale,
    y0 + (Math.floor(chosen / width) + pixelCenter) / scale,
  ] as const
}

export function rasterize(scene: Studio, quality: "drag" | "view" | "print") {
  const pass = sweep(
    scene.faces,
    camera,
    quality === "drag" ? sampling.drag : quality === "view" ? sampling.preview : 0,
  )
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
