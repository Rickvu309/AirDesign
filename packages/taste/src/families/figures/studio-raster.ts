import { cross, unit as normalize } from "./mesh-math.js"
import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { type Studio, type Faces, type Surface, stride } from "./studio-scene.js"
import type { Raster } from "./studio-png.js"
import { fail } from "./scene-read.js"
import { anchors, partAt } from "./studio-anchors.js"
import { type Bounds, contact, cover, floorBasis } from "./studio-floor.js"

const layout = counts({ id: 18, vertex: 6, nx: 3, ny: 4, nz: 5 })

const pixelCenter = 1 / 2
const sampling = counts({
  maxSide: 2100,
  oversample: 1.6,
  pixels: 2400000,
  minArea: 1e-10,
  clipAfter: 12,
  steps: 80_000_000,
  slack: 1e-7,
  parallel: 0.95,
  preview: 800,
  sameNormal: 0.01,
  drag: 320,
  dragFootprint: 128,
  dragNormal: 0.04,
})

const shadowMap = counts({ bias: 1.2, slope: 1.5, minimumCos: 0.1, reach: 2 })

const ambientLight = counts({ taps: 10, reach: 0.045, angle: 2.4, range: 0.075, bias: 0.04, floor: 0.24, gain: 0.2 })

const transfer = counts({
  entries: 8192,
  peak: 24,
  white: 0.75,
  shoulder: 2.51,
  toe: 0.03,
  rolloff: 2.43,
  linear: 0.59,
  floor: 0.14,
})

const encode = counts({ knee: 0.0031308, linear: 12.92, scale: 1.055, black: 0.055, gamma: 2.4 })

const surface = counts({ dielectric: 0.04, minimumCos: 1e-4, spread: 1.45, sharp: 0.01, coat: 0.035, fresnelPower: 5 })

const studio = counts({
  floor: 0.16,
  horizon: 0.085,
  sky: 0.5,
  band: 0.35,
  horizonLevel: -0.08,
  softness: 0.06,
  diffuseFloor: 0.1,
  diffuseTop: 0.5,
})

const rig = counts({ wrap: 0.25, key: 0, fade: 0.25, area: 4 })

const lights = [
  counts({ lateral: 0, down: 0, front: 0, across: 0.36, up: 0.26, edge: 0.09, power: 6 }),
  counts({ lateral: 0.15, down: -1, front: 0.15, across: 0.8, up: 0.3, edge: 0.2, power: 1.5 }),
  counts({ lateral: 0.92, down: -0.1, front: -0.38, across: 0.06, up: 0.77, edge: 0.08, power: 4 }),
  counts({ lateral: -0.95, down: -0.15, front: -0.28, across: 0.07, up: 0.56, edge: 0.075, power: 2.2 }),
  counts({ lateral: 0.4, down: -0.2, front: 0.9, across: 0.7, up: 0.45, edge: 0.3, power: 0.55 }),
  counts({ lateral: 0.05, down: 0.95, front: 0.3, across: 0.9, up: 0.35, edge: 0.25, power: 0.3 }),
]

const softness = counts({ corner: 0.7, cubic: 3 })

const lens = counts({ field: 0.45 })

const split = counts({
  roughBias: 0.0275,
  bias: 0.0425,
  scale: 1.04,
  roughScale: 0.572,
  floor: 0.04,
  lift: 0.022,
  grazing: 9.28,
  falloff: 16,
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

function sweep(faces: Faces, basis: Basis, resolution: number, clear?: Float32Array, around?: Bounds) {
  const { u, v, direction: w } = basis
  const { x0, x1, y0, y1 } = cover(extent(faces, basis), around)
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
  const ids = new Uint32Array(visible ? sampleCount : 0)
  const normals = new Float32Array(visible ? pixel.rgb * sampleCount : 0)
  const seen = visible && clear ? sampleCount : 0
  const glassDepth = new Float32Array(seen).fill(-Infinity)
  const glassIds = new Uint32Array(seen)
  const glassNormals = new Float32Array(pixel.rgb * seen)
  let work = 0
  for (let a = 0; a < faces.length; a += stride) {
    const b = a + layout.vertex,
      c = b + layout.vertex,
      id = faces[c + layout.vertex]!
    const see = clear !== undefined && clear[partAt(id + 1)]! > 0
    if (see && !visible) continue
    const near = see ? glassDepth : depth,
      owner = see ? glassIds : ids,
      facing = see ? glassNormals : normals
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
        if (d <= near[i]!) continue
        near[i] = d
        if (!visible) continue
        owner[i] = id + 1
        const nx = r * faces[a + layout.nx]! + s * faces[b + layout.nx]! + t * faces[c + layout.nx]!,
          ny = r * faces[a + layout.ny]! + s * faces[b + layout.ny]! + t * faces[c + layout.ny]!,
          nz = r * faces[a + layout.nz]! + s * faces[b + layout.nz]! + t * faces[c + layout.nz]!
        const inv = (nz < 0 ? -1 : 1) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
        facing[pixel.rgb * i] = nx * inv
        facing[pixel.rgb * i + 1] = ny * inv
        facing[pixel.rgb * i + 2] = nz * inv
      }
    }
  }
  for (let i = 0; i < seen; i++) if (glassDepth[i]! <= depth[i]!) glassIds[i] = 0
  return { width, height, x0, y0, x1, y1, depth, ids, normals, scale, front: glassIds, glassDepth, glassNormals }
}

type Pass = ReturnType<typeof sweep>

function shadows(faces: Faces, w: Point, clear?: Float32Array) {
  const u = normalize(cross(w, Math.abs(w[1]) > sampling.parallel ? [1, 0, 0] : [0, 1, 0]))
  const v = cross(u, w)
  const { x0, y0, depth, width, height, scale } = sweep(faces, { u, v, direction: w }, sampling.preview, clear)
  const reach = shadowMap.reach
  return (x: number, y: number, z: number, cos: number) => {
    const fx = (x * u[0] + y * u[1] + z * u[2] - x0) * scale - pixelCenter
    const fy = (x * v[0] + y * v[1] + z * v[2] - y0) * scale - pixelCenter
    const sx = Math.floor(fx),
      sy = Math.floor(fy)
    const d =
      x * w[0] + y * w[1] + z * w[2] + (shadowMap.bias + shadowMap.slope / Math.max(shadowMap.minimumCos, cos)) / scale
    let lit = 0,
      total = 0
    for (let j = sy - reach + 1; j <= sy + reach; j++) {
      const wy = reach - Math.abs(j - fy)
      if (wy <= 0) continue
      for (let k = sx - reach + 1; k <= sx + reach; k++) {
        const wx = reach - Math.abs(k - fx)
        if (wx <= 0) continue
        const weight = wx * wy
        total += weight
        if (j < 0 || k < 0 || j >= height || k >= width || depth[j * width + k]! <= d) lit += weight
      }
    }
    return total > 0 ? lit / total : 1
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

const filmic = (energy: number) =>
  (energy * (transfer.shoulder * energy + transfer.toe)) /
  (energy * (transfer.rolloff * energy + transfer.linear) + transfer.floor)
const srgb = (linear: number) =>
  linear <= encode.knee ? linear * encode.linear : encode.scale * linear ** (encode.gamma ** -1) - encode.black
const curve = Uint8ClampedArray.from({ length: transfer.entries + 1 }, (_, i) => {
  const value = transfer.peak * (i / transfer.entries) ** 2
  return Math.round(pixel.max * srgb(Math.min(1, filmic(value * transfer.white))))
})
const display = (value: number) =>
  curve[Math.round(Math.sqrt(Math.min(1, Math.max(0, value) / transfer.peak)) * transfer.entries)]!

function softbox(x: number, y: number, wide: number, tall: number, soft: number) {
  const round = Math.min(wide, tall) * softness.corner
  const ox = Math.max(0, Math.abs(x) - wide + round),
    oy = Math.max(0, Math.abs(y) - tall + round)
  const outside = Math.sqrt(ox * ox + oy * oy) - round
  const t = (soft - outside) / (2 * soft)
  if (t <= 0) return 0
  const k = t >= 1 ? 1 : t * t * (softness.cubic - 2 * t)
  return (k * wide * tall) / (Math.max(wide, soft) * Math.max(tall, soft))
}

function rigOf(key: Point) {
  return lights.map(({ lateral, down, front, across, up, edge, power }, index) => {
    const direction = index === rig.key ? key : normalize([lateral, down, front])
    const horizontal = normalize(
      Math.abs(direction[1]) > sampling.parallel ? cross(direction, [1, 0, 0]) : cross([0, -1, 0], direction),
    )
    const vertical = cross(direction, horizontal)
    return {
      direction,
      horizontal,
      vertical,
      across,
      up,
      edge,
      power,
      area: (rig.area * across * up * power) / Math.PI,
    }
  })
}

function shade(scene: Studio, pass: Pass, quick: boolean, sample: boolean, clear?: Float32Array) {
  const { width, height, ids, depth, normals, x0, y0, scale, front, glassDepth, glassNormals } = pass
  const output = new Uint8ClampedArray(width * height * pixel.channels)
  const tolerance = quick ? sampling.dragNormal : sampling.sameNormal
  const rowChannels = normals.length / height
  const base = scene.grains.size ? new Float32Array(rowChannels) : undefined
  const gloss = scene.grains.size ? new Float32Array(rowChannels) : undefined
  const light = normalize(scene.light)
  const table = rigOf(light)
  const shadow = quick ? undefined : shadows(scene.faces, light, clear)
  const occlusion = quick ? undefined : ambient(pass)
  const finishes = scene.surfaces.map((paint: Surface) => {
    const { color, roughness, metalness, emission, transmission } = paint
    const alpha = roughness * roughness
    const f0 = color.map((c) => surface.dielectric + (c - surface.dielectric) * metalness)
    return {
      color,
      emission,
      tint: color.map(srgb),
      darkest: srgb(Math.min(...color)),
      roughness,
      f0,
      albedo: color.map((c) => c * (1 - metalness) * (1 - transmission) ** 2),
      blur: surface.sharp + surface.spread * alpha,
      power: 2 ** (-split.falloff * alpha - 1),
      coat: paint.coat,
    }
  })
  const side = Math.max(width, height)
  const radiance = (rx: number, ry: number, rz: number, blur: number, visible: number) => {
    const up = -ry
    const t = (up - studio.horizonLevel + studio.softness + blur) / (2 * (studio.softness + blur))
    const k = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (softness.cubic - 2 * t)
    const below = Math.min(1, Math.max(0, (studio.horizonLevel - up) / (studio.band + blur)))
    let sum =
      studio.horizon +
      (studio.floor - studio.horizon) * (1 - k) * below +
      (studio.sky - studio.horizon) * k * Math.max(0, up)
    for (let n = 0; n < table.length; n++) {
      const { direction, horizontal, vertical, across, up, edge, power } = table[n]!
      const facing = rx * direction[0] + ry * direction[1] + rz * direction[2]
      if (facing <= 0) continue
      const x = rx * horizontal[0] + ry * horizontal[1] + rz * horizontal[2]
      const y = rx * vertical[0] + ry * vertical[1] + rz * vertical[2]
      const energy = power * Math.min(1, facing / rig.fade) * (n === rig.key ? visible : 1)
      sum += softbox(x, y, across, up, edge + blur) * energy
    }
    return sum
  }
  const irradiance = (nx: number, ny: number, nz: number, visible: number) => {
    let sum = studio.diffuseFloor + ((studio.diffuseTop - studio.diffuseFloor) * (1 - ny)) / 2
    for (let n = 0; n < table.length; n++) {
      const { direction, area } = table[n]!
      const cos = (nx * direction[0] + ny * direction[1] + nz * direction[2] + rig.wrap) / (1 + rig.wrap)
      if (cos > 0) sum += cos * area * (n === rig.key ? visible : 1)
    }
    return sum
  }
  const body = new Float64Array(pixel.rgb),
    shine = new Float64Array(pixel.rgb),
    behind = new Float64Array(pixel.rgb)
  let vx = 0,
    vy = 0,
    vz = 1
  const lit = (part: number, nx: number, ny: number, nz: number, wx: number, wy: number, wz: number, ao: number) => {
    const { color, emission, roughness, f0, albedo, blur, power, coat } = finishes[part]!
    const along = nx * vx + ny * vy + nz * vz
    const cosV = Math.max(surface.minimumCos, along)
    const rx = 2 * along * nx - vx,
      ry = 2 * along * ny - vy,
      rz = 2 * along * nz - vz
    const cosine = nx * light[0] + ny * light[1] + nz * light[2]
    const visible = cosine > -rig.wrap ? (shadow?.(wx, wy, wz, Math.max(0, cosine)) ?? 1) : 0
    const reflected = radiance(rx, ry, rz, blur, visible)
    const diffuse = albedo[0] || albedo[1] || albedo[2] ? irradiance(nx, ny, nz, visible) * ao : 0
    const lean = 1 - roughness
    const bias = Math.min(lean * lean, 2 ** (-split.grazing * cosV)) * lean + split.bias - split.roughBias * roughness
    const scaleTerm = -split.scale * bias + split.scale - split.roughScale * roughness
    const biasTerm = split.scale * bias - split.floor + split.lift * roughness
    const specularOcclusion = Math.min(1, Math.max(0, (cosV + ao) ** power - 1 + ao))
    const fresnelCoat = coat
      ? coat * (surface.dielectric + (1 - surface.dielectric) * (1 - cosV) ** surface.fresnelPower)
      : 0
    const coatLight = coat ? radiance(rx, ry, rz, surface.coat, visible) * fresnelCoat * specularOcclusion : 0
    const under = 1 - fresnelCoat
    for (let j = 0; j < pixel.rgb; j++) {
      const f = f0[j]!
      const spec =
        reflected * (f * scaleTerm + biasTerm) * (1 + f * ((scaleTerm + biasTerm) ** -1 - 1)) * specularOcclusion
      body[j] = scene.exposure * (albedo[j]! * diffuse + spec) * under
      shine[j] = scene.exposure * (coatLight + color[j]! * emission)
    }
    return cosV
  }
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const glass = clear ? front[i] : 0
      if (!ids[i] && !glass) continue
      const wx = x0 + (x + pixelCenter) / scale,
        wy = y0 + (y + pixelCenter) / scale
      const grain = scene.grains.size ? scene.grains.get(ids[i]!) : undefined
      const nx = normals[i * pixel.rgb]!,
        ny = normals[i * pixel.rgb + 1]!,
        nz = normals[i * pixel.rgb + 2]!
      const texture = grain?.(wx, wy, depth[i]!, scale, nx, ny, nz) ?? 1
      const pair = (x - (x % 2)) * pixel.rgb
      if (sample && (x % 2 || y % 2)) {
        const ref = i - (x % 2) - (y % 2) * width
        if (
          ids[ref] === ids[i] &&
          (!clear || front[ref] === glass) &&
          Math.abs(normals[ref * pixel.rgb]! - nx) < tolerance &&
          Math.abs(normals[ref * pixel.rgb + 1]! - ny) < tolerance &&
          (!glass ||
            (!grain &&
              Math.abs(glassNormals[ref * pixel.rgb]! - glassNormals[i * pixel.rgb]!) < tolerance &&
              Math.abs(glassNormals[ref * pixel.rgb + 1]! - glassNormals[i * pixel.rgb + 1]!) < tolerance))
        ) {
          if (grain && base && gloss) {
            for (let j = 0; j < pixel.rgb; j++)
              output[i * pixel.channels + j] = display(base[pair + j]! * texture + gloss[pair + j]!)
            output[i * pixel.channels + pixel.alpha] = pixel.max
          } else {
            for (let j = 0; j < pixel.channels; j++) output[i * pixel.channels + j] = output[ref * pixel.channels + j]!
          }
          continue
        }
      }
      const px = ((x - width / 2) / side) * lens.field,
        py = ((y - height / 2) / side) * lens.field
      const toEye = 1 / Math.sqrt(1 + px * px + py * py)
      vx = -px * toEye
      vy = -py * toEye
      vz = toEye
      if (ids[i]) {
        lit(partAt(ids[i]!), nx, ny, nz, wx, wy, depth[i]!, occlusion?.(x, y, i, nx, ny, nz) ?? 1)
        for (let j = 0; j < pixel.rgb; j++) {
          if (grain && base && gloss && !(x % 2 || y % 2)) {
            base[pair + j] = body[j]!
            gloss[pair + j] = shine[j]!
          }
          behind[j] = body[j]! * texture + shine[j]!
          if (!glass) output[i * pixel.channels + j] = display(behind[j]!)
        }
        output[i * pixel.channels + pixel.alpha] = pixel.max
      } else behind.fill(0)
      if (!glass) continue
      const part = partAt(glass),
        through = clear![part]!,
        { color, tint, darkest } = finishes[part]!
      const cosV = lit(
        part,
        glassNormals[i * pixel.rgb]!,
        glassNormals[i * pixel.rgb + 1]!,
        glassNormals[i * pixel.rgb + 2]!,
        wx,
        wy,
        glassDepth[i]!,
        1,
      )
      const passed = through * (1 - surface.dielectric - (1 - surface.dielectric) * (1 - cosV) ** surface.fresnelPower)
      const tintDepth = 1 - through * Math.min(1, cosV)
      const cover = ids[i] ? 1 : 1 - passed * darkest
      for (let j = 0; j < pixel.rgb; j++) {
        const reflection = body[j]! + shine[j]!
        output[i * pixel.channels + j] = ids[i]
          ? display(reflection + passed * (1 - tintDepth * (1 - color[j]!)) * behind[j]!)
          : (display(reflection) + passed * (tint[j]! - darkest) * pixel.max) / cover
      }
      output[i * pixel.channels + pixel.alpha] = Math.round(pixel.max * cover)
    }
  }
  return { width, height, pixels: output }
}

export function reduce({ width, height, pixels }: Raster, factor: number): Raster {
  const w = Math.ceil(width / factor),
    h = Math.ceil(height / factor)
  const sx = width / w,
    sy = height / h
  const out = new Uint8ClampedArray(w * h * pixel.channels)
  for (let y = 0; y < h; y++) {
    const top = y * sy,
      bottom = Math.min(height, (y + 1) * sy)
    for (let x = 0; x < w; x++) {
      const left = x * sx,
        right = Math.min(width, (x + 1) * sx)
      let r = 0,
        g = 0,
        b = 0,
        a = 0
      for (let row = Math.floor(top); row < bottom; row++) {
        const dy = Math.min(row + 1, bottom) - Math.max(row, top)
        for (let col = Math.floor(left); col < right; col++) {
          const dx = Math.min(col + 1, right) - Math.max(col, left)
          const i = (row * width + col) * pixel.channels
          const weight = dx * dy * pixels[i + pixel.alpha]!
          r += weight * pixels[i]!
          g += weight * pixels[i + 1]!
          b += weight * pixels[i + 2]!
          a += weight
        }
      }
      const i = (y * w + x) * pixel.channels
      out[i] = r / (a || 1)
      out[i + 1] = g / (a || 1)
      out[i + 2] = b / (a || 1)
      out[i + pixel.alpha] = a / (sx * sy)
    }
  }
  return { width: w, height: h, pixels: out }
}

export function rasterize(scene: Studio, quality: "drag" | "view" | "print") {
  const clear = scene.surfaces.some((s) => s.transmission > 0)
    ? Float32Array.from(scene.surfaces, (s) => s.transmission)
    : undefined
  const floor = scene.ground
    ? contact(
        sweep(scene.faces, floorBasis(scene.camera), quality === "drag" ? sampling.dragFootprint : sampling.drag),
        scene.camera,
        scene.ground,
      )
    : undefined
  const pass = sweep(
    scene.faces,
    camera,
    quality === "drag" ? sampling.drag : quality === "view" ? sampling.preview : 0,
    clear,
    floor?.bounds,
  )
  const { x0, y0, x1, y1, width, scale } = pass
  const wanted = scene.pins.map(({ on }) => scene.names.indexOf(on))
  const found = anchors(pass, clear ? wanted.filter((p) => !clear[p]) : wanted)
  const covers = clear ? wanted.filter((p) => clear[p]! > 0) : []
  if (covers.length) {
    const ids = pass.front.map((id, i) => (pass.ids[i] ? 0 : id))
    const mask = { ids, width, height: pass.height }
    const exposed = anchors(mask, covers)
    const backed = covers.filter((part) => !exposed.has(part))
    if (backed.length) {
      ids.set(pass.front)
      for (const i of found.values()) ids[i] = 0
      for (const [part, i] of anchors(mask, backed)) found.set(part, i)
    }
    for (const [part, i] of exposed) found.set(part, i)
  }
  const pins = scene.pins.flatMap(({ on }, at) => {
    const i = found.get(scene.names.indexOf(on))
    if (i === undefined) return []
    const point = [
      x0 + ((i % width) + pixelCenter) / scale,
      y0 + (Math.floor(i / width) + pixelCenter) / scale,
    ] as const
    return [{ point, on, at }]
  })
  const bitmap = shade(scene, pass, quality === "drag", quality !== "view", clear)
  floor?.paint(pass, bitmap.pixels)
  return {
    bitmap: quality === "print" ? reduce(bitmap, sampling.oversample) : bitmap,
    pins,
    low: [x0, y0] as const,
    high: [x1, y1] as const,
  }
}
