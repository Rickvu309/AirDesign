import { counts } from "../../tree/index.js"
import type { Camera, Point } from "./camera.js"
import { type Faces, type Surface, stride } from "./studio-scene.js"
import { type Pass, pixelCenter } from "./studio-depth.js"
import { type Hit, cast as castWorld, treeOf, type Tree } from "./studio-bvh.js"
import { type Lens, stretchAt } from "./studio-lens.js"
import { keyShadow } from "./studio-shadow.js"
import { surfaceAt } from "./studio-anchors.js"
import { studioFrame } from "./studio-frame.js"

import type { Room } from "./studio-room-read.js"

const trace = counts({
  grid: 8,
  across: 8,
  rows: 4,
  lampRays: 16,
  push: 0.0002,
  far: 1e6,
  closest: 25,
  key: 0.6,
  darkest: 0.5,
  target: 0.5,
  shoulder: 0.8,
  headroom: 0.42,
  neutral: 0.7,
  lowest: 0.25,
  highest: 64,
  normalPower: 16,
  planeReach: 2.5,
  passes: 3,
  ringStep: 2,
  bounceFill: 0.35,
  lamp: 3,
  similar: 0.5,
  reach: 2,
  shine: 0.35,
  seed: 0x9e3779b9,
  mix: 0x85ebca6b,
  spin: 0xc2b2ae35,
  red: 0.2126,
  green: 0.7152,
  blue: 0.0722,
})

const mixing = counts({
  first: 13,
  second: 16,
  range: 4294967296,
  across: 131,
  around: 257,
  lamp: 7919,
  pick: 7,
  golden: 2.399963,
  floor: 0.001,
  none: 0.000001,
})
const { axes, triangle, second } = counts({ axes: 3, triangle: 9, second: 6 })

const tone = counts({
  sunRed: 1.7,
  sunGreen: 1.6,
  sunBlue: 1.46,
  skyRed: 0.75,
  skyGreen: 0.88,
  skyBlue: 1.05,
  groundRed: 0.4,
  groundGreen: 0.36,
  groundBlue: 0.32,
  softness: 0.28,
  sunRays: 6,
  sunCone: 0.012,
  fine: 4,
})
const sunColor: Point = [tone.sunRed, tone.sunGreen, tone.sunBlue]
const skyColor: Point = [tone.skyRed, tone.skyGreen, tone.skyBlue]
const groundColor: Point = [tone.groundRed, tone.groundGreen, tone.groundBlue]

export const roomShine = trace.shine

const lum = (c: ArrayLike<number>) => trace.red * c[0]! + trace.green * c[1]! + trace.blue * c[2]!

function hash(n: number) {
  let h = Math.imul(n ^ trace.seed, trace.mix)
  h ^= h >>> mixing.first
  h = Math.imul(h, trace.spin)
  h ^= h >>> mixing.second
  return (h >>> 0) / mixing.range
}

function basis(nx: number, ny: number, nz: number) {
  const sign = nz >= 0 ? 1 : -1
  const a = -1 / (sign + nz),
    b = nx * ny * a
  return [1 + sign * nx * nx * a, sign * b, -sign * nx, b, sign + ny * ny * a, -ny] as const
}

function upright(faces: Faces, view: Camera) {
  const { world } = studioFrame(view)
  const [w0, w1, w2] = [world([1, 0, 0]), world([0, 1, 0]), world([0, 0, 1])]
  const out = new Float64Array(faces.length)
  for (let i = 0; i < faces.length; i += stride) {
    for (let v = 0; v < stride - 1; v += axes) {
      const x = faces[i + v]!,
        y = faces[i + v + 1]!,
        z = faces[i + v + 2]!
      out[i + v] = w0[0] * x + w1[0] * y + w2[0] * z
      out[i + v + 1] = w0[1] * x + w1[1] * y + w2[1] * z
      out[i + v + 2] = w0[2] * x + w1[2] * y + w2[2] * z
    }
    out[i + stride - 1] = faces[i + stride - 1]!
  }
  return { out, w0, w1, w2 }
}

function lampList(tree: Tree, surfaces: readonly Surface[]) {
  const list: number[] = [],
    cdf: number[] = []
  let total = 0
  for (let t = 0; t < tree.parts.length; t++) {
    const surface = surfaces[tree.parts[t]!]
    if (!surface?.emission) continue
    const o = t * triangle
    const [ax, ay, az, bx, by, bz] = [axes, axes + 1, axes + 2, second, second + 1, second + 2].map(
      (k) => tree.triangles[o + k]!,
    ) as [number, number, number, number, number, number]
    const area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2
    total += area * surface.emission * lum(surface.color)
    list.push(t)
    cdf.push(total)
  }
  return { list, cdf, total }
}

export function roomLight(
  room: Room,
  faces: Faces,
  surfaces: readonly Surface[],
  pass: Pass,
  clear: Float32Array | undefined,
  lens: Lens | undefined,
  view: Camera,
) {
  const { out: turnedFaces, w0, w1, w2 } = upright(faces, view)
  const tree = treeOf(turnedFaces, (part) => (clear?.[part] ?? 0) > 0)
  const { screen } = studioFrame(view)
  const sun = room.sun && screen(room.sun)
  const [ux, uy, uz] = screen([0, 0, 1])
  const sky = skyColor.map((c) => c * room.sky)
  const ground = groundColor.map((c) => c * room.sky)
  const hit: Hit = { t: 0, triangle: 0 }
  const albedo = surfaces.map(({ color, metalness, transmission }) =>
    color.map((c) => c * (1 - metalness) * (1 - transmission) ** 2),
  )
  const cast = (o: ArrayLike<number>, dx: number, dy: number, dz: number, far: number, any: boolean) =>
    castWorld(
      tree,
      w0[0] * o[0]! + w1[0] * o[1]! + w2[0] * o[2]!,
      w0[1] * o[0]! + w1[1] * o[1]! + w2[1] * o[2]!,
      w0[2] * o[0]! + w1[2] * o[1]! + w2[2] * o[2]!,
      w0[0] * dx + w1[0] * dy + w2[0] * dz,
      w0[1] * dx + w1[1] * dy + w2[1] * dz,
      w0[2] * dx + w1[2] * dy + w2[2] * dz,
      far,
      any,
      hit,
    )
  const turned = new Float64Array(axes)
  const back = (x: number, y: number, z: number) => {
    turned[0] = w0[0] * x + w0[1] * y + w0[2] * z
    turned[1] = w1[0] * x + w1[1] * y + w1[2] * z
    turned[2] = w2[0] * x + w2[1] * y + w2[2] * z
    return turned
  }
  const extent = Math.hypot(tree.high[0] - tree.low[0], tree.high[1] - tree.low[1], tree.high[2] - tree.low[2]) || 1
  const push = extent * trace.push
  const shadowMap = sun && keyShadow(faces, sun, tone.softness, clear, undefined)
  const sunAt = (p: ArrayLike<number>, nx: number, ny: number, nz: number) => {
    if (!sun || !shadowMap) return 0
    const facing = nx * sun[0] + ny * sun[1] + nz * sun[2]
    return facing > 0 ? shadowMap(p[0]!, p[1]!, p[2]!, facing, nx, ny, nz) * facing : 0
  }
  const sunAxis = sun && basis(sun[0], sun[1], sun[2])
  const ray = new Float64Array(axes)
  const sunSeen = (p: ArrayLike<number>, nx: number, ny: number, nz: number, seed: number) => {
    if (!sun || !sunAxis) return 0
    const facing = nx * sun[0] + ny * sun[1] + nz * sun[2]
    if (facing <= 0) return 0
    ray[0] = p[0]! + nx * push
    ray[1] = p[1]! + ny * push
    ray[2] = p[2]! + nz * push
    const n = tone.sunRays,
      turn = hash(seed) * 2 * Math.PI
    let open = 0
    for (let k = 0; k < n; k++) {
      const r = tone.sunCone * Math.sqrt((k + pixelCenter) / n),
        a = turn + k * mixing.golden
      const u = r * Math.cos(a),
        v = r * Math.sin(a)
      if (
        !cast(
          ray,
          sun[0] + u * sunAxis[0]! + v * sunAxis[axes]!,
          sun[1] + u * sunAxis[1]! + v * sunAxis[axes + 1]!,
          sun[2] + u * sunAxis[2]! + v * sunAxis[axes + 2]!,
          trace.far,
          true,
        )
      )
        open++
    }
    return (open / n) * facing
  }
  const openTo = (p: ArrayLike<number>, nx: number, ny: number, nz: number, seed: number) => {
    const facing = sun ? nx * sun[0] + ny * sun[1] + nz * sun[2] : 0
    return facing > 0 ? sunSeen(p, nx, ny, nz, seed) / facing : 0
  }
  const skyAt = (dx: number, dy: number, dz: number, out: Float64Array, weight: number) => {
    const c = dx * ux + dy * uy + dz * uz
    for (let j = 0; j < axes; j++)
      out[j] = out[j]! + weight * (c >= 0 ? ground[j]! + (sky[j]! - ground[j]!) * Math.sqrt(c) : ground[j]! * (1 + c))
  }
  const lamps = lampList(tree, surfaces)
  const from = new Float64Array(axes)
  const lampLight = (p: ArrayLike<number>, nx: number, ny: number, nz: number, seed: number, out: Float64Array) => {
    if (!lamps.total) return
    from[0] = p[0]! + nx * push
    from[1] = p[1]! + ny * push
    from[2] = p[2]! + nz * push
    const n = trace.lampRays
    for (let k = 0; k < n; k++) {
      const pick = ((k + hash(seed + k * mixing.pick)) / n) * lamps.total
      let lo = 0,
        hi = lamps.cdf.length - 1
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (lamps.cdf[mid]! < pick) lo = mid + 1
        else hi = mid
      }
      const t = lamps.list[lo]!
      let a = hash(seed * mixing.first + k),
        b = hash(seed * mixing.second + k + 1)
      if (a + b > 1) {
        a = 1 - a
        b = 1 - b
      }
      const o = t * triangle,
        v = tree.triangles
      back(
        v[o]! + a * v[o + axes]! + b * v[o + second]!,
        v[o + 1]! + a * v[o + (axes + 1)]! + b * v[o + (second + 1)]!,
        v[o + 2]! + a * v[o + (axes + 2)]! + b * v[o + (second + 2)]!,
      )
      let dx = turned[0]! - from[0]!,
        dy = turned[1]! - from[1]!,
        dz = turned[2]! - from[2]!
      const d2 = dx * dx + dy * dy + dz * dz,
        d = Math.sqrt(d2)
      dx /= d
      dy /= d
      dz /= d
      const cosP = nx * dx + ny * dy + nz * dz
      if (cosP <= 0) continue
      back(tree.normals[t * axes]!, tree.normals[t * axes + 1]!, tree.normals[t * axes + 2]!)
      const cosQ = Math.abs(turned[0]! * dx + turned[1]! * dy + turned[2]! * dz)
      if (cast(from, dx, dy, dz, d - push * (axes + 1), true)) continue
      const { color, emission } = surfaces[tree.parts[t]!]!
      const weight =
        (trace.lamp * cosP * cosQ * lamps.total) / (Math.max(d2, trace.closest) * emission * lum(color) * Math.PI * n)
      for (let j = 0; j < axes; j++) out[j] = out[j]! + weight * color[j]! * emission
    }
  }
  const { width, height, ids, depth, normals, x0, y0, scale } = pass
  const perspective = lens && lens.distance !== Infinity ? lens : undefined
  const position = (i: number, out: Float64Array) => {
    const x = i % width,
      y = (i - x) / width
    const qx = x0 + (x + pixelCenter) / scale,
      qy = y0 + (y + pixelCenter) / scale
    const stretch = perspective ? stretchAt(perspective, depth[i]!) : 1
    out[0] = perspective ? perspective.center[0] + (qx - perspective.center[0]) * stretch : qx
    out[1] = perspective ? perspective.center[1] + (qy - perspective.center[1]) * stretch : qy
    out[2] = depth[i]!
  }
  const step = trace.grid
  const cols = Math.ceil(width / step),
    rows = Math.ceil(height / step)
  const spot = new Int32Array(cols * rows).fill(-1)
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const cx = Math.min(width - 1, c * step + (step >> 1)),
        cy = Math.min(height - 1, r * step + (step >> 1))
      let found = -1
      for (let ring = 0; ring <= step && found < 0; ring++)
        for (let dy = -ring; dy <= ring && found < 0; dy++)
          for (let dx = -ring; dx <= ring && found < 0; dx++) {
            const x = cx + dx,
              y = cy + dy
            if (
              x < c * step ||
              y < r * step ||
              x >= Math.min(width, (c + 1) * step) ||
              y >= Math.min(height, (r + 1) * step)
            )
              continue
            if (ids[y * width + x]) found = y * width + x
          }
      spot[r * cols + c] = found
    }
  const here = new Float64Array(axes),
    origin = new Float64Array(axes),
    sum = new Float64Array(axes)
  const gridPos = new Float32Array(cols * rows * axes),
    gridNormal = new Float32Array(cols * rows * axes),
    sunGrid = new Float32Array(cols * rows)
  let indirect = new Float32Array(cols * rows * axes)
  for (let g = 0; g < spot.length; g++) {
    const i = spot[g]!
    if (i < 0) continue
    position(i, here)
    const nx = normals[i * axes]!,
      ny = normals[i * axes + 1]!,
      nz = normals[i * axes + 2]!
    gridPos.set(here, g * axes)
    gridNormal[g * axes] = nx
    gridNormal[g * axes + 1] = ny
    gridNormal[g * axes + 2] = nz
    sum.fill(0)
    const frame = basis(nx, ny, nz)
    const turn = hash(g)
    const across = trace.across,
      n = trace.rows * across
    origin[0] = here[0]! + nx * push
    origin[1] = here[1]! + ny * push
    origin[2] = here[2]! + nz * push
    for (let k = 0; k < n; k++) {
      const u1 = (Math.floor(k / across) + hash(g * mixing.across + k)) / trace.rows
      const u2 = ((k % across) + hash(g * mixing.around + k)) / across + turn
      const r = Math.sqrt(u1),
        a = 2 * Math.PI * u2
      const lx = r * Math.cos(a),
        ly = r * Math.sin(a),
        lz = Math.sqrt(Math.max(0, 1 - u1))
      const dx = lx * frame[0] + ly * frame[axes]! + lz * nx,
        dy = lx * frame[1] + ly * frame[axes + 1]! + lz * ny,
        dz = lx * frame[2] + ly * frame[axes + 2]! + lz * nz
      if (!cast(origin, dx, dy, dz, trace.far, false)) {
        skyAt(dx, dy, dz, sum, 1)
        continue
      }
      const t = hit.triangle
      back(tree.normals[t * axes]!, tree.normals[t * axes + 1]!, tree.normals[t * axes + 2]!)
      const flip = turned[0]! * dx + turned[1]! * dy + turned[2]! * dz > 0 ? -1 : 1
      const mx = turned[0]! * flip,
        my = turned[1]! * flip,
        mz = turned[2]! * flip
      here[0] = origin[0]! + dx * hit.t
      here[1] = origin[1]! + dy * hit.t
      here[2] = origin[2]! + dz * hit.t
      const reach = sunAt(here, mx, my, mz)
      const c = mx * ux + my * uy + mz * uz
      const tint = albedo[tree.parts[t]!]!
      for (let j = 0; j < axes; j++) {
        const fill = (sky[j]! * (1 + c)) / 2 + (ground[j]! * (1 - c)) / 2
        sum[j] = sum[j]! + tint[j]! * (reach * sunColor[j]! + fill * trace.bounceFill)
      }
    }
    for (let j = 0; j < axes; j++) sum[j] = sum[j]! / n
    position(i, here)
    lampLight(here, nx, ny, nz, g * mixing.lamp, sum)
    indirect.set(sum, g * axes)
    sunGrid[g] = sunSeen(here, nx, ny, nz, g)
  }
  const cell = step / scale
  const similar = (g: number, other: number, reach: number) => {
    const dot =
      gridNormal[g * axes]! * gridNormal[other * axes]! +
      gridNormal[g * axes + 1]! * gridNormal[other * axes + 1]! +
      gridNormal[g * axes + 2]! * gridNormal[other * axes + 2]!
    if (dot <= trace.similar) return 0
    const plane =
      Math.abs(
        (gridPos[other * axes]! - gridPos[g * axes]!) * gridNormal[g * axes]! +
          (gridPos[other * axes + 1]! - gridPos[g * axes + 1]!) * gridNormal[g * axes + 1]! +
          (gridPos[other * axes + 2]! - gridPos[g * axes + 2]!) * gridNormal[g * axes + 2]!,
      ) / reach
    return dot ** trace.normalPower * Math.exp(-plane * plane)
  }
  for (let p = 0; p < trace.passes; p++) {
    const next = new Float32Array(indirect.length)
    const reach = ((1 << p) * trace.ringStep) / 2
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const g = r * cols + c
        if (spot[g]! < 0) continue
        let w = 0
        sum.fill(0)
        for (let down = -trace.reach; down <= trace.reach; down++)
          for (let side = -trace.reach; side <= trace.reach; side++) {
            const rr = r + down * reach,
              cc = c + side * reach
            if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue
            const other = rr * cols + cc
            if (spot[other]! < 0) continue
            const weight =
              similar(g, other, cell * (1 + reach)) *
              (trace.reach + 1 - Math.abs(side)) *
              (trace.reach + 1 - Math.abs(down))
            w += weight
            for (let j = 0; j < axes; j++) sum[j] = sum[j]! + weight * indirect[other * axes + j]!
          }
        for (let j = 0; j < axes; j++) next[g * axes + j] = sum[j]! / w
      }
    indirect = next
  }
  const mean = [0, 0, 0]
  const levels: number[] = []
  const incident: number[] = []
  for (let g = 0; g < spot.length; g++)
    if (spot[g]! >= 0) for (let j = 0; j < axes; j++) mean[j] = mean[j]! + indirect[g * axes + j]!
  const grey = lum(mean) || 1
  const balance = mean.map((m) => (grey / (m || grey)) ** trace.neutral)
  for (let g = 0; g < spot.length; g++) {
    const i = spot[g]!
    if (i < 0) continue
    for (let j = 0; j < axes; j++) indirect[g * axes + j] = indirect[g * axes + j]! * balance[j]!
    const tint = albedo[surfaceAt(ids[i]!)] ?? [1, 1, 1]
    const falling = [0, 1, 2].map((j) => indirect[g * axes + j]! + sunGrid[g]! * sunColor[j]!)
    levels.push(lum(falling.map((v, j) => v * tint[j]!)))
    incident.push(lum(falling))
  }
  const keyOf = (list: number[]) => list.sort((a, b) => a - b)[Math.floor(list.length * trace.key)] || 1
  const keyLevel = Math.max(keyOf(levels), keyOf(incident) * trace.darkest)
  const exposure = Math.min(trace.highest, Math.max(trace.lowest, trace.target / keyLevel))
  const at = new Float64Array(axes)
  const gather = (i: number, nx: number, ny: number, nz: number, out: Float64Array, ring: number) => {
    const x = i % width,
      y = (i - x) / width
    const fc = (x + pixelCenter) / step - pixelCenter,
      fr = (y + pixelCenter) / step - pixelCenter
    const c0 = Math.floor(fc),
      r0 = Math.floor(fr)
    let w = 0
    out.fill(0)
    for (let dr = -ring; dr <= 1 + ring; dr++)
      for (let dc = -ring; dc <= 1 + ring; dc++) {
        const r = r0 + dr,
          c = c0 + dc
        if (r < 0 || c < 0 || r >= rows || c >= cols) continue
        const g = r * cols + c
        if (spot[g]! < 0) continue
        const near = Math.max(0, 1 - Math.abs(fc - c) / (1 + ring)) * Math.max(0, 1 - Math.abs(fr - r) / (1 + ring))
        const plane =
          Math.abs(
            (gridPos[g * axes]! - at[0]!) * nx +
              (gridPos[g * axes + 1]! - at[1]!) * ny +
              (gridPos[g * axes + 2]! - at[2]!) * nz,
          ) /
          (cell * trace.planeReach * (1 + ring))
        const bend = Math.max(
          0,
          gridNormal[g * axes]! * nx + gridNormal[g * axes + 1]! * ny + gridNormal[g * axes + 2]! * nz,
        )
        const weight = (near + mixing.floor) * bend ** trace.normalPower * Math.exp(-plane * plane)
        w += weight
        for (let j = 0; j < axes; j++) out[j] = out[j]! + weight * indirect[g * axes + j]!
      }
    if (w < mixing.none) return false
    for (let j = 0; j < axes; j++) out[j] = out[j]! / w
    return true
  }
  const average = mean.map((m, j) => (m * balance[j]!) / Math.max(1, levels.length))
  const fine = tone.fine
  const fineCols = Math.ceil(width / fine),
    fineRows = Math.ceil(height / fine)
  const opens = new Float32Array(sun ? fineCols * fineRows : 0).fill(-1)
  if (sun)
    for (let r = 0; r < fineRows; r++)
      for (let c = 0; c < fineCols; c++) {
        const k = Math.min(height - 1, r * fine) * width + Math.min(width - 1, c * fine)
        if (!ids[k]) continue
        position(k, at)
        opens[r * fineCols + c] = openTo(at, normals[k * axes]!, normals[k * axes + 1]!, normals[k * axes + 2]!, k)
      }
  const sunlit = (i: number, nx: number, ny: number, nz: number) => {
    if (!sun) return 0
    const facing = nx * sun[0] + ny * sun[1] + nz * sun[2]
    if (facing <= 0) return 0
    const x = i % width,
      y = (i - x) / width
    const c = Math.floor(x / fine),
      r = Math.floor(y / fine)
    let low = 1,
      high = 0
    for (let dr = 0; dr <= 1; dr++)
      for (let dc = 0; dc <= 1; dc++) {
        const v = r + dr < fineRows && c + dc < fineCols ? opens[(r + dr) * fineCols + c + dc]! : -1
        low = Math.min(low, v)
        high = Math.max(high, v)
      }
    if (low >= 0 && (high <= 0 || low >= 1)) return low * facing
    return sunSeen(at, nx, ny, nz, i)
  }
  const light = (i: number, out: Float64Array) => {
    position(i, at)
    const nx = normals[i * axes]!,
      ny = normals[i * axes + 1]!,
      nz = normals[i * axes + 2]!
    if (!gather(i, nx, ny, nz, out, 0) && !gather(i, nx, ny, nz, out, trace.reach)) out.set(average)
    const direct = sunlit(i, nx, ny, nz)
    for (let j = 0; j < axes; j++) out[j] = exposure * (out[j]! + direct * sunColor[j]!)
    if (!lens?.standing) return
    const tint = albedo[surfaceAt(ids[i]!)]!
    const peak = Math.max(out[0]! * tint[0]!, out[1]! * tint[1]!, out[2]! * tint[2]!)
    if (peak > trace.shoulder) {
      const excess = peak - trace.shoulder
      const gain = (trace.shoulder + excess / (1 + excess / trace.headroom)) / peak
      for (let j = 0; j < axes; j++) out[j] = out[j]! * gain
    }
  }
  return { light, glow: exposure * trace.lamp }
}
