import { unit as normalize } from "./mesh-math.js"
import { counts } from "../../tree/index.js"
import { type Studio, type Surface } from "./studio-scene.js"
import type { Raster } from "./studio-png.js"
import { type Pass, camera, pixel, pixelCenter, resampler, sampling, sweep } from "./studio-depth.js"
import { anchors, partAt, spotted, surfaceAt } from "./studio-anchors.js"
import { pinPoints } from "./studio-pin-point.js"
import { standIn } from "./studio-stand-in.js"
import { inkLayer } from "./studio-ink.js"
import { contact, floorBasis } from "./studio-floor.js"
import { antialias, edges } from "./studio-sharp.js"
import { occlusion as skyOf } from "./studio-occlusion.js"
import { keyShadow } from "./studio-shadow.js"
import { lighting, wrap } from "./studio-light.js"
import { srgb, display } from "./studio-tone.js"
import { hatching, ink as hatchInk, matte } from "./studio-section.js"
import { eye, projected, seenCut, stretchAt, viewDepths } from "./studio-lens.js"
import { defocus } from "./studio-focus.js"
import { ghostPainter, seeThrough } from "./studio-ghost.js"
import { roomLight, roomShine } from "./studio-room.js"
import { refraction } from "./studio-refract.js"

const ambientLight = counts({ taps: 10, reach: 0.045, angle: 2.4, range: 0.075, bias: 0.04, floor: 0.24, gain: 0.2 })

const surface = counts({ dielectric: 0.04, minimumCos: 1e-4, coat: 0.14, fresnelPower: 5 })

const field = counts({ wide: 0.45 })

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
  const across = new Int32Array(ambientLight.taps),
    down = new Int32Array(ambientLight.taps),
    offsets = new Int32Array(ambientLight.taps)
  for (let k = 0; k < ambientLight.taps; k++) {
    const radius = Math.max(2, extent * ambientLight.reach * ((k + 1) / ambientLight.taps) ** 2)
    across[k] = Math.round(Math.cos(k * ambientLight.angle) * radius)
    down[k] = Math.round(Math.sin(k * ambientLight.angle) * radius)
    offsets[k] = down[k]! * width + across[k]!
  }
  const range = extent * ambientLight.range
  return (x: number, y: number, i: number, nx: number, ny: number, nz: number) => {
    let sum = 0
    const here = depth[i]!
    for (let k = 0; k < ambientLight.taps; k++) {
      const dx = across[k]!,
        dy = down[k]!
      if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue
      const dz = (depth[i + offsets[k]!]! - here) * scale
      if (dz <= -range || dz >= range) continue
      const dot = nx * dx + ny * dy + nz * dz
      if (dot <= 0) continue
      const r = Math.sqrt(dx * dx + dy * dy + dz * dz)
      sum += Math.max(0, dot / r - ambientLight.bias) * Math.max(0, 1 - r / range)
    }
    return 1 - strength * Math.min(1 - ambientLight.floor, sum * ambientLight.gain)
  }
}

function shade(
  scene: Studio,
  pass: Pass,
  quick: boolean,
  sample: boolean,
  clear?: Float32Array,
  seam?: Uint8Array,
  shadow?: ReturnType<typeof keyShadow>,
  room?: ReturnType<typeof roomLight>,
) {
  const { width, height, ids, depth, normals, x0, y0, x1, y1, scale, front, glassDepth, glassNormals, caps } = pass
  const reuse = sample && !quick
  const fine = reuse ? scale / 2 : scale
  const patterns = new Map([...scene.patterns].filter(([, pattern]) => pattern.visible(fine)))
  const bends = new Map([...patterns].flatMap(([id, { bend }]) => (bend === undefined ? [] : [[id, bend] as const])))
  const output = new Uint8ClampedArray(width * height * pixel.channels)
  const tolerance = quick ? sampling.dragNormal : sampling.sameNormal
  const rowChannels = normals.length / height
  const base = scene.grains.size ? new Float32Array(rowChannels) : undefined
  const gloss = scene.grains.size ? new Float32Array(rowChannels) : undefined
  const light = normalize(scene.light)
  const paintGhost = ghostPainter(scene.surfaces, front, glassNormals, width, height, light, display)
  const illuminate = lighting(scene.environment)
  const strength = scene.shadows.occlusion
  const traced = room !== undefined
  const occlusion = quick || !strength || traced ? undefined : ambient(pass, strength)
  const sky = quick || traced ? undefined : skyOf(scene, pass, { strength, radius: scene.shadows.radius }, clear)
  let here = -1
  const cutAt = scene.surfaces.length
  const lines = caps.length ? hatching(Math.max(x1 - x0, y1 - y0), scale) : undefined
  const plain = caps.length && sample ? new Uint8ClampedArray(output.length) : undefined
  const finishes = [...scene.surfaces, ...(caps.length ? scene.surfaces.map(matte) : [])].map((paint: Surface) => {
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
      power: 2 ** (-split.falloff * alpha - 1),
      coat: paint.coat,
    }
  })
  const side = Math.max(width, height)
  const reflected = new Float64Array(pixel.rgb),
    diffuse = new Float64Array(pixel.rgb),
    coatLight = new Float64Array(pixel.rgb)
  const lens = scene.lens && scene.lens.distance !== Infinity ? scene.lens : undefined
  const body = new Float64Array(pixel.rgb),
    shine = new Float64Array(pixel.rgb),
    behind = new Float64Array(pixel.rgb)
  const bender = bends.size && clear ? refraction(width, height) : undefined
  let vx = 0,
    vy = 0,
    vz = 1,
    tiltX = 0,
    tiltY = 0,
    perUnit = fine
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
    part = surfaceAt(id),
    cut = false,
  ) => {
    const facing = lens ? Math.abs(nx * vx + ny * vy + nz * vz) : nz
    const detail = patterns.size && !cut ? patterns.get(id)?.sample(wx, wy, wz, perUnit, facing, nx, ny, nz) : undefined
    tiltX = detail ? detail.x - nx : 0
    tiltY = detail ? detail.y - ny : 0
    if (detail) {
      nx = detail.x
      ny = detail.y
      nz = detail.z
    }
    const { color, emission, roughness, f0, albedo, power, coat } = finishes[cut ? part + cutAt : part]!
    const along = nx * vx + ny * vy + nz * vz
    const cosV = Math.max(surface.minimumCos, along)
    const rx = 2 * along * nx - vx,
      ry = 2 * along * ny - vy,
      rz = 2 * along * nz - vz
    const cosine = nx * light[0] + ny * light[1] + nz * light[2]
    const visible =
      cosine <= -wrap ? 0 : !shadow ? 1 : cut && cosine <= 0 ? 0 : shadow(wx, wy, wz, Math.max(0, cosine), nx, ny, nz)
    illuminate(reflected, rx, ry, rz, roughness, room ? 0 : visible)
    if (room && here >= 0) {
      for (let j = 0; j < pixel.rgb; j++) reflected[j] = reflected[j]! * roomShine
      room.light(here, diffuse)
    } else if (albedo[0] || albedo[1] || albedo[2]) illuminate(diffuse, nx, ny, nz, 1, visible)
    const lean = 1 - roughness
    const bias = Math.min(lean * lean, 2 ** (-split.grazing * cosV)) * lean + split.bias - split.roughBias * roughness
    const scaleTerm = -split.scale * bias + split.scale - split.roughScale * roughness
    const biasTerm = split.scale * bias - split.floor + split.lift * roughness
    const specularOcclusion = Math.min(1, Math.max(0, (cosV + ao) ** power - 1 + ao)) * open
    const fresnelCoat = coat
      ? coat * (surface.dielectric + (1 - surface.dielectric) * (1 - cosV) ** surface.fresnelPower)
      : 0
    if (coat) illuminate(coatLight, rx, ry, rz, surface.coat, visible)
    const under = 1 - fresnelCoat
    const flat = (scaleTerm + biasTerm) ** -1 - 1
    for (let j = 0; j < pixel.rgb; j++) {
      const f = f0[j]!
      const spec = reflected[j]! * (f * scaleTerm + biasTerm) * (1 + f * flat) * specularOcclusion
      body[j] = scene.exposure * (albedo[j]! * diffuse[j]! * ao + spec) * under * (detail?.tone ?? 1)
      shine[j] =
        scene.exposure *
        (coatLight[j]! * fresnelCoat * specularOcclusion + color[j]! * emission * (room ? room.glow : 1))
    }
    return cosV
  }
  const ink = inkLayer(scene, pass, lit, body, shine, display)
  const row = (y: number) => {
    for (let x = 0, i = y * width; x < width; x++, i++) {
      const glass = clear ? front[i] : 0
      if (!ids[i] && !glass) continue
      const sx = x0 + (x + pixelCenter) / scale,
        sy = y0 + (y + pixelCenter) / scale
      const stretch = lens ? stretchAt(lens, ids[i] ? depth[i]! : glassDepth[i]!) : 1
      perUnit = fine / stretch
      const wx = lens ? lens.center[0] + (sx - lens.center[0]) * stretch : sx,
        wy = lens ? lens.center[1] + (sy - lens.center[1]) * stretch : sy
      const grain = scene.grains.size ? scene.grains.get(ids[i]!) : undefined
      const nx = normals[i * pixel.rgb]!,
        ny = normals[i * pixel.rgb + 1]!,
        nz = normals[i * pixel.rgb + 2]!
      const texture = grain?.(wx, wy, depth[i]!, scale, nx, ny, nz) ?? 1
      const { mark, sheen } = ink?.marks(i, ids[i]!, glass ?? 0, wx, wy, depth[i]!, [nx, ny, nz]) ?? {}
      const pair = (x - (x % 2)) * pixel.rgb
      const capped = caps.length > 0 && caps[i] === 1
      const ghostPixel = paintGhost !== undefined && !!glass && scene.surfaces[surfaceAt(glass)]?.ghost !== undefined
      if (
        sample &&
        !ghostPixel &&
        (x % 2 || y % 2) &&
        (reuse || !(patterns.has(ids[i]!) || (glass && patterns.has(glass)))) &&
        !(glass && bends.has(glass))
      ) {
        const ref = i - (x % 2) - (y % 2) * width
        if (
          !seam?.[i] &&
          (!ink || ink.free(i, ref)) &&
          ids[ref] === ids[i] &&
          caps[ref] === caps[i] &&
          (!clear || front[ref] === glass) &&
          Math.abs(normals[ref * pixel.rgb]! - nx) < tolerance &&
          Math.abs(normals[ref * pixel.rgb + 1]! - ny) < tolerance &&
          (!glass ||
            (!grain &&
              Math.abs(glassNormals[ref * pixel.rgb]! - glassNormals[i * pixel.rgb]!) < tolerance &&
              Math.abs(glassNormals[ref * pixel.rgb + 1]! - glassNormals[i * pixel.rgb + 1]!) < tolerance))
        ) {
          if (grain && base && gloss) {
            for (let j = 0; j < pixel.rgb; j++) behind[j] = base[pair + j]! * texture + gloss[pair + j]!
            display(behind, output, i * pixel.channels)
            output[i * pixel.channels + pixel.alpha] = pixel.max
          } else {
            const from = capped && !glass ? plain! : output
            for (let j = 0; j < pixel.channels; j++) output[i * pixel.channels + j] = from[ref * pixel.channels + j]!
          }
          if (capped && !glass) hatchInk(output, i * pixel.channels, lines!(wx, wy, partAt(ids[i]!)))
          bender?.copy(i, ref)
          continue
        }
      }
      const px = lens ? (sx - lens.center[0]) / lens.distance : ((x - width / 2) / side) * field.wide,
        py = lens ? (sy - lens.center[1]) / lens.distance : ((y - height / 2) / side) * field.wide
      const toEye = 1 / Math.sqrt(1 + px * px + py * py)
      vx = -px * toEye
      vy = -py * toEye
      vz = toEye
      if (ids[i]) {
        const seen = sky?.(x, y, i)
        const ao = (occlusion?.(x, y, i, nx, ny, nz) ?? 1) * (seen ? seen[0]! : 1)
        const open = seen ? seen[1]! : 1
        here = i
        lit(ids[i]!, nx, ny, nz, wx, wy, depth[i]!, ao, open, surfaceAt(ids[i]!), capped)
        here = -1
        ink?.over(mark, ids[i]!, [nx, ny, nz], wx, wy, depth[i]!, ao, open)
        for (let j = 0; j < pixel.rgb; j++) {
          if (grain && base && gloss && !(x % 2 || y % 2)) {
            base[pair + j] = body[j]!
            gloss[pair + j] = shine[j]!
          }
          behind[j] = body[j]! * texture + shine[j]!
        }
        bender?.keep(i, behind)
        if (!glass) display(behind, output, i * pixel.channels)
        output[i * pixel.channels + pixel.alpha] = pixel.max
        if (capped && !glass) {
          plain?.set(output.subarray(i * pixel.channels, (i + 1) * pixel.channels), i * pixel.channels)
          hatchInk(output, i * pixel.channels, lines!(wx, wy, partAt(ids[i]!)))
        }
      } else behind.fill(0)
      if (!glass) continue
      if (paintGhost?.(output, i, x, y, behind, !!ids[i])) {
        if (!ids[i]) ink?.onGlass(sheen, i, glass, wx, wy, output, 1)
        continue
      }
      const part = surfaceAt(glass),
        through = clear![part]!,
        { color, tint, darkest } = finishes[part]!
      const rib = bender && bends.get(glass)
      const pane = rib && lens ? stretchAt(lens, glassDepth[i]!) : 1
      if (rib) perUnit = scale / pane
      const cosV = lit(
        glass,
        glassNormals[i * pixel.rgb]!,
        glassNormals[i * pixel.rgb + 1]!,
        glassNormals[i * pixel.rgb + 2]!,
        rib && lens ? lens.center[0] + (sx - lens.center[0]) * pane : wx,
        rib && lens ? lens.center[1] + (sy - lens.center[1]) * pane : wy,
        glassDepth[i]!,
        1,
      )
      const passed = through * (1 - surface.dielectric - (1 - surface.dielectric) * (1 - cosV) ** surface.fresnelPower)
      const tintDepth = 1 - through * Math.min(1, cosV)
      if (rib) {
        for (let j = 0; j < pixel.rgb; j++)
          reflected[j] = (body[j]! + shine[j]!) * (mark ? 1 - passed * mark.coverage : 1)
        const distance = ids[i] ? ((glassDepth[i]! - depth[i]!) * scale) / pane : Infinity
        bender!.defer(
          i,
          glass,
          reflected,
          passed,
          tintDepth,
          [tiltX, tiltY],
          distance,
          (rib * scale) / pane,
          sheen && { sheen, wx, wy },
        )
        continue
      }
      for (let j = 0; j < pixel.rgb; j++) {
        const reflection = (body[j]! + shine[j]!) * (mark ? 1 - passed * mark.coverage : 1)
        behind[j] = reflection + passed * (1 - tintDepth * (1 - color[j]!)) * behind[j]!
      }
      const at = i * pixel.channels
      display(behind, output, at)
      if (ids[i]) continue
      const glint = Math.max(output[at]!, output[at + 1]!, output[at + 2]!) / pixel.max
      const transmitted = Math.min(passed * (1 - glint / 2), 1 - glint)
      const cover = 1 - transmitted * darkest
      for (let j = 0; j < pixel.rgb; j++) {
        output[at + j] = (output[at + j]! + transmitted * (tint[j]! - darkest) * pixel.max) / cover
      }
      output[i * pixel.channels + pixel.alpha] = Math.round(pixel.max * cover)
      ink?.onGlass(sheen, i, glass, wx, wy, output, cover)
    }
  }
  for (let y = 0; y < height; y++) row(y)
  bender?.finish(
    output,
    (glass) => finishes[surfaceAt(glass)]!,
    display,
    (extra, i, glass, out, cover) => {
      const { sheen, wx, wy } = extra as {
        sheen: Parameters<NonNullable<typeof ink>["onGlass"]>[0]
        wx: number
        wy: number
      }
      ink?.onGlass(sheen, i, glass, wx, wy, out, cover)
    },
  )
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
  const clear = seeThrough(scene.surfaces)
  const light = normalize(scene.light)
  const lightRoom = quality === "print" && scene.room !== undefined
  const shadow =
    quality === "drag" || lightRoom
      ? undefined
      : keyShadow(scene.faces, light, scene.shadows.softness, clear, scene.cut)
  const floor = scene.ground
    ? contact(
        sweep(
          scene.faces,
          floorBasis(scene.camera),
          quality === "drag" ? sampling.dragFootprint : sampling.drag,
          undefined,
          undefined,
          undefined,
          scene.cut,
        ),
        scene.camera,
        scene.ground,
        shadow && { light, lit: shadow },
        scene.lens,
      )
    : undefined
  const lens = scene.lens
  const seen = lens ? projected(scene.faces, lens) : scene.faces
  const cut = seenCut(lens, scene.cut)
  const frame = lens && { ...(lens.window ? { window: lens.window } : {}), ...(eye(lens) ? { eye: eye(lens)! } : {}) }
  const pass = sweep(
    seen,
    camera,
    quality === "drag" ? sampling.drag : quality === "view" ? sampling.preview : 0,
    clear,
    floor?.bounds,
    undefined,
    cut,
    frame,
  )
  if (lens) viewDepths(lens, [pass.depth, pass.glassDepth])
  const { x0, y0, x1, y1, width, scale } = pass
  const wanted = scene.pins.map(({ on }) => scene.names.indexOf(on))
  const { found, spots } = spotted(pass, clear ? wanted.filter((p) => !clear[p]) : wanted)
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
  const exact = pinPoints(scene)
  const pins = scene.pins.flatMap(({ on }, at) => {
    const spot = exact[at]
    if (spot) return [{ point: spot, on, at }]
    const part = scene.names.indexOf(on)
    const flat = (n: number) =>
      [x0 + ((n % width) + pixelCenter) / scale, y0 + (Math.floor(n / width) + pixelCenter) / scale] as const
    const i = found.get(part)
    if (i === undefined) {
      const stand = standIn(seen, pass, part)
      return stand === undefined ? [] : [{ point: flat(stand), on, at }]
    }
    const spare = spots.get(part)
    return [{ point: flat(i), on, at, ...(spare?.length ? { spots: spare.map(flat) } : {}) }]
  })
  const seam = quality === "print" ? edges(pass) : undefined
  const room = lightRoom
    ? roomLight(scene.room!.light, scene.room!.faces, scene.surfaces, pass, clear, lens, scene.camera)
    : undefined
  const bitmap = shade(scene, pass, quality === "drag", quality !== "view", clear, seam, shadow, room)
  floor?.paint(pass, bitmap.pixels)
  const shown = seam ? antialias(pass, seam, bitmap, resampler(seen, pass, seam, clear, cut, eye(lens))) : bitmap
  if (lens) defocus(shown, pass, lens)
  return {
    bitmap: shown,
    pins,
    low: [x0, y0] as const,
    high: [x1, y1] as const,
  }
}
