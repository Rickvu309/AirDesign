import { cross, unit as normalize } from "./mesh-math.js"
import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { type Studio, type Surface } from "./studio-scene.js"
import type { Raster } from "./studio-png.js"
import { type Pass, camera, pixel, pixelCenter, sampling, sweep } from "./studio-depth.js"
import { anchors, partAt } from "./studio-anchors.js"
import { contact, floorBasis } from "./studio-floor.js"
import { antialias, edges } from "./studio-sharp.js"
import { occlusion as skyOf } from "./studio-occlusion.js"
import { keyShadow } from "./studio-shadow.js"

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

function ambient({ depth, width, height, scale }: Pass, strength: number) {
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
    return 1 - strength * Math.min(1 - ambientLight.floor, sum * ambientLight.gain)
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

function shade(
  scene: Studio,
  pass: Pass,
  quick: boolean,
  sample: boolean,
  clear?: Float32Array,
  seam?: Uint8Array,
  shadow?: ReturnType<typeof keyShadow>,
) {
  const { width, height, ids, depth, normals, x0, y0, scale, front, glassDepth, glassNormals } = pass
  const reuse = sample && !quick
  const fine = reuse ? scale / 2 : scale
  const patterns = new Map([...scene.patterns].filter(([, pattern]) => pattern.visible(fine)))
  const output = new Uint8ClampedArray(width * height * pixel.channels)
  const tolerance = quick ? sampling.dragNormal : sampling.sameNormal
  const rowChannels = normals.length / height
  const base = scene.grains.size ? new Float32Array(rowChannels) : undefined
  const gloss = scene.grains.size ? new Float32Array(rowChannels) : undefined
  const light = normalize(scene.light)
  const table = rigOf(light)
  const strength = scene.shadows.occlusion
  const occlusion = quick || !strength ? undefined : ambient(pass, strength)
  const sky = quick ? undefined : skyOf(scene, pass, { strength, radius: scene.shadows.radius }, clear)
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
  const inked = scene.prints.size ? new Uint8Array(width * height) : undefined
  const under = new Float64Array(2 * pixel.rgb)
  type Mark = ReturnType<ReturnType<typeof scene.prints.get> & {}>
  const overprint = (
    mark: Mark,
    id: number,
    nx: number,
    ny: number,
    nz: number,
    wx: number,
    wy: number,
    wz: number,
    ao: number,
    open: number,
  ) => {
    if (!mark) return
    for (let j = 0; j < pixel.rgb; j++) {
      under[j] = body[j]!
      under[j + pixel.rgb] = shine[j]!
    }
    lit(id, nx, ny, nz, wx, wy, wz, ao, open, mark.ink)
    for (let j = 0; j < pixel.rgb; j++) {
      body[j] = under[j]! + (body[j]! - under[j]!) * mark.coverage
      shine[j] = under[j + pixel.rgb]! + (shine[j]! - under[j + pixel.rgb]!) * mark.coverage
    }
  }
  let vx = 0,
    vy = 0,
    vz = 1
  const lit = (
    id: number,
    nx: number,
    ny: number,
    nz: number,
    wx: number,
    wy: number,
    wz: number,
    ao: number,
    open = 1,
    part = partAt(id),
  ) => {
    const detail = patterns.size ? patterns.get(id)?.sample(wx, wy, wz, fine, nx, ny, nz) : undefined
    if (detail) {
      nx = detail.x
      ny = detail.y
      nz = detail.z
    }
    const { color, emission, roughness, f0, albedo, blur, power, coat } = finishes[part]!
    const along = nx * vx + ny * vy + nz * vz
    const cosV = Math.max(surface.minimumCos, along)
    const rx = 2 * along * nx - vx,
      ry = 2 * along * ny - vy,
      rz = 2 * along * nz - vz
    const cosine = nx * light[0] + ny * light[1] + nz * light[2]
    const visible = cosine > -rig.wrap ? (shadow?.(wx, wy, wz, Math.max(0, cosine), nx, ny, nz) ?? 1) : 0
    const reflected = radiance(rx, ry, rz, blur, visible)
    const diffuse = albedo[0] || albedo[1] || albedo[2] ? irradiance(nx, ny, nz, visible) * ao : 0
    const lean = 1 - roughness
    const bias = Math.min(lean * lean, 2 ** (-split.grazing * cosV)) * lean + split.bias - split.roughBias * roughness
    const scaleTerm = -split.scale * bias + split.scale - split.roughScale * roughness
    const biasTerm = split.scale * bias - split.floor + split.lift * roughness
    const specularOcclusion = Math.min(1, Math.max(0, (cosV + ao) ** power - 1 + ao)) * open
    const fresnelCoat = coat
      ? coat * (surface.dielectric + (1 - surface.dielectric) * (1 - cosV) ** surface.fresnelPower)
      : 0
    const coatLight = coat ? radiance(rx, ry, rz, surface.coat, visible) * fresnelCoat * specularOcclusion : 0
    const under = 1 - fresnelCoat
    for (let j = 0; j < pixel.rgb; j++) {
      const f = f0[j]!
      const spec =
        reflected * (f * scaleTerm + biasTerm) * (1 + f * ((scaleTerm + biasTerm) ** -1 - 1)) * specularOcclusion
      body[j] = scene.exposure * (albedo[j]! * diffuse + spec) * under * (detail?.tone ?? 1)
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
      const mark = inked && ids[i] ? scene.prints.get(ids[i]!)?.(wx, wy, depth[i]!, scale, nx, ny, nz) : undefined
      const sheen =
        inked && glass
          ? scene.prints.get(glass)?.(
              wx,
              wy,
              glassDepth[i]!,
              scale,
              glassNormals[i * pixel.rgb]!,
              glassNormals[i * pixel.rgb + 1]!,
              glassNormals[i * pixel.rgb + 2]!,
            )
          : undefined
      if (mark || sheen) inked![i] = 1
      const pair = (x - (x % 2)) * pixel.rgb
      if (sample && (x % 2 || y % 2) && (reuse || !(patterns.has(ids[i]!) || (glass && patterns.has(glass))))) {
        const ref = i - (x % 2) - (y % 2) * width
        if (
          !seam?.[i] &&
          !inked?.[i] &&
          !inked?.[ref] &&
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
        const seen = sky?.(x, y, i)
        const ao = (occlusion?.(x, y, i, nx, ny, nz) ?? 1) * (seen ? seen[0]! : 1)
        const open = seen ? seen[1]! : 1
        lit(ids[i]!, nx, ny, nz, wx, wy, depth[i]!, ao, open)
        overprint(mark, ids[i]!, nx, ny, nz, wx, wy, depth[i]!, ao, open)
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
        glass,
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
      if (!sheen) continue
      lit(
        glass,
        glassNormals[i * pixel.rgb]!,
        glassNormals[i * pixel.rgb + 1]!,
        glassNormals[i * pixel.rgb + 2]!,
        wx,
        wy,
        glassDepth[i]!,
        1,
        1,
        sheen.ink,
      )
      const seen = cover + sheen.coverage * (1 - cover)
      for (let j = 0; j < pixel.rgb; j++)
        output[i * pixel.channels + j] =
          (display(body[j]! + shine[j]!) * sheen.coverage +
            output[i * pixel.channels + j]! * cover * (1 - sheen.coverage)) /
          seen
      output[i * pixel.channels + pixel.alpha] = Math.round(pixel.max * seen)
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
  const light = normalize(scene.light)
  const shadow = quality === "drag" ? undefined : keyShadow(scene.faces, light, scene.shadows.softness, clear)
  const floor = scene.ground
    ? contact(
        sweep(scene.faces, floorBasis(scene.camera), quality === "drag" ? sampling.dragFootprint : sampling.drag),
        scene.camera,
        scene.ground,
        shadow && { light, lit: shadow },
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
  const seam = quality === "print" ? edges(pass) : undefined
  const bitmap = shade(scene, pass, quality === "drag", quality !== "view", clear, seam, shadow)
  floor?.paint(pass, bitmap.pixels)
  return {
    bitmap: seam
      ? antialias(pass, seam, bitmap, (shift) => sweep(scene.faces, camera, 0, clear, floor?.bounds, shift, seam))
      : bitmap,
    pins,
    low: [x0, y0] as const,
    high: [x1, y1] as const,
  }
}
