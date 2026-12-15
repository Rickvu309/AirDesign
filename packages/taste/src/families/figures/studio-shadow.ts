import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { cross, unit as normalize } from "./mesh-math.js"
import { type Faces, stride } from "./studio-scene.js"
import type { Cut } from "./studio-section.js"
import { pixelCenter, sampling, sweep } from "./studio-depth.js"
import { surfaceAt } from "./studio-anchors.js"

const key = counts({
  bias: 1,
  push: 1.5,
  tent: 2,
  search: 3,
  angle: 0.2,
  widest: 24,
  grid: 12,
  spacing: 2.5,
  passed: 0.9,
  id: 18,
  steepest: 4,
  flattest: 0.05,
})

function blocks(depth: Float32Array, width: number, height: number, side: number) {
  const cols = Math.ceil(width / side),
    rows = Math.ceil(height / side)
  const high = new Float32Array(cols * rows).fill(-Infinity),
    low = new Float32Array(cols * rows).fill(Infinity)
  const row = (y: number) => {
    for (let x = 0; x < width; x++) {
      const cell = Math.floor(y / side) * cols + Math.floor(x / side),
        d = depth[y * width + x]!
      if (d > high[cell]!) high[cell] = d
      if (d < low[cell]!) low[cell] = d
    }
  }
  for (let y = 0; y < height; y++) row(y)
  const top = new Float32Array(cols * rows),
    bottom = new Float32Array(cols * rows)
  const spread = (r: number) => {
    for (let c = 0; c < cols; c++) {
      let most = -Infinity,
        least = r && c && r < rows - 1 && c < cols - 1 ? Infinity : -Infinity
      for (let j = Math.max(0, r - 1); j <= Math.min(rows - 1, r + 1); j++)
        for (let k = Math.max(0, c - 1); k <= Math.min(cols - 1, c + 1); k++) {
          most = Math.max(most, high[j * cols + k]!)
          least = Math.min(least, low[j * cols + k]!)
        }
      top[r * cols + c] = most
      bottom[r * cols + c] = least
    }
  }
  for (let r = 0; r < rows; r++) spread(r)
  const cell = (fx: number, fy: number) => {
    const c = Math.floor(fx / side),
      r = Math.floor(fy / side)
    return c < 0 || r < 0 || c >= cols || r >= rows ? -1 : r * cols + c
  }
  return { cell, top, bottom }
}

function lookup(
  faces: Faces,
  u: Point,
  v: Point,
  w: Point,
  near: number,
  side: number,
  clear?: Float32Array,
  cut?: Cut,
) {
  const { x0, y0, depth, width, height, scale } = sweep(
    faces,
    { u, v, direction: w },
    sampling.preview,
    clear,
    undefined,
    undefined,
    cut,
  )
  const small = blocks(depth, width, height, near)
  const large = blocks(depth, width, height, side)
  const spot = { fx: 0, fy: 0, d: 0 }
  const place = (x: number, y: number, z: number) => {
    spot.fx = (x * u[0] + y * u[1] + z * u[2] - x0) * scale - pixelCenter
    spot.fy = (x * v[0] + y * v[1] + z * v[2] - y0) * scale - pixelCenter
    spot.d = x * w[0] + y * w[1] + z * w[2]
    return spot
  }
  const deeper = (col: number, row: number, level: number) =>
    col < 0 || row < 0 || col >= width || row >= height ? 0 : depth[row * width + col]! - level
  const compare = (px: number, py: number, level: number) => {
    const sx = Math.floor(px),
      sy = Math.floor(py),
      tx = px - sx,
      ty = py - sy
    const shut = (col: number, row: number) => (deeper(col, row, level) > 0 ? 0 : 1)
    return (
      (shut(sx, sy) * (1 - tx) + shut(sx + 1, sy) * tx) * (1 - ty) +
      (shut(sx, sy + 1) * (1 - tx) + shut(sx + 1, sy + 1) * tx) * ty
    )
  }
  const penumbra = (fx: number, fy: number, reach: number, grid: number, step: number, level: number) => {
    let lit = 0
    for (let j = 0; j < grid; j++) {
      const py = fy - reach + (j + pixelCenter) * step
      const sy = Math.floor(py),
        ty = py - sy
      const inside = sy >= 0 && sy + 1 < height
      const upper = sy * width,
        lower = upper + width
      for (let k = 0; k < grid; k++) {
        const px = fx - reach + (k + pixelCenter) * step
        const sx = Math.floor(px),
          tx = px - sx
        if (inside && sx >= 0 && sx + 1 < width) {
          const a = depth[upper + sx]! > level ? 0 : 1,
            b = depth[upper + sx + 1]! > level ? 0 : 1,
            c = depth[lower + sx]! > level ? 0 : 1,
            d = depth[lower + sx + 1]! > level ? 0 : 1
          lit += (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty
        } else lit += compare(px, py, level)
      }
    }
    return lit
  }
  const tent = (fx: number, fy: number, level: number) => {
    const sx = Math.floor(fx),
      sy = Math.floor(fy)
    let lit = 0,
      total = 0
    for (let j = sy - key.tent + 1; j <= sy + key.tent; j++) {
      const wy = key.tent - Math.abs(j - fy)
      if (wy <= 0) continue
      for (let k = sx - key.tent + 1; k <= sx + key.tent; k++) {
        const wx = key.tent - Math.abs(k - fx)
        if (wx <= 0) continue
        total += wx * wy
        if (deeper(k, j, level) <= 0) lit += wx * wy
      }
    }
    return total > 0 ? lit / total : 1
  }
  const settled = (fx: number, fy: number, level: number, deepest: number) => {
    const fine = small.cell(fx, fy)
    if (fine >= 0 && small.top[fine]! <= level) return 1
    const coarse = large.cell(fx, fy)
    if (coarse >= 0 && large.bottom[coarse]! > deepest) return 0
    return undefined
  }
  return { place, deeper, penumbra, tent, settled, scale }
}

function glassOnly(faces: Faces, clear: Float32Array) {
  const kept: number[] = []
  for (let a = 0; a < faces.length; a += stride)
    if (clear[surfaceAt(faces[a + key.id]! + 1)]! > 0) for (let i = a; i < a + stride; i++) kept.push(faces[i]!)
  return Float64Array.from(kept)
}

export function keyShadow(faces: Faces, light: Point, softness: number, clear?: Float32Array, cut?: Cut) {
  const w = light
  const u = normalize(cross(w, Math.abs(w[1]) > sampling.parallel ? [1, 0, 0] : [0, 1, 0]))
  const v = cross(u, w)
  const spread = softness * key.angle
  const search = Math.max(1, Math.round(softness * key.search))
  const near = (spread ? search : key.tent) + 1
  const side = (spread ? key.widest : key.tent) + 2
  const solid = lookup(faces, u, v, w, near, side, clear, cut)
  const glassFaces = clear ? glassOnly(faces, clear) : undefined
  const glass = glassFaces?.length ? lookup(glassFaces, u, v, w, near, side) : undefined
  const through = clear ? key.passed * Math.max(...clear) : 0
  const soft = (map: typeof solid, fx: number, fy: number, level: number, slope: number) => {
    const close = level + slope * 2 * near
    const known = map.settled(fx, fy, close, level + slope * side)
    if (known !== undefined) return known
    if (!spread) return map.tent(fx, fy, close)
    let gap = 0,
      found = 0
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const deeper = map.deeper(Math.round(fx + k * search), Math.round(fy + j * search), close)
        if (deeper > 0) {
          gap += deeper
          found++
        }
      }
    if (!found) return 1
    const reach = Math.min(key.widest, (gap / found) * spread * map.scale)
    if (reach <= key.tent) return map.tent(fx, fy, close)
    const grid = Math.min(key.grid, Math.ceil((2 * reach) / key.spacing))
    const step = (2 * reach) / grid
    const lifted = level + slope * reach
    return map.penumbra(fx, fy, reach, grid, step, lifted) / (grid * grid)
  }
  let nx = 0,
    ny = 0,
    nz = 0
  const probe = (map: typeof solid, x: number, y: number, z: number, cos: number) => {
    const lean = Math.sqrt(Math.max(0, 1 - cos * cos))
    const push = (key.push * lean) / map.scale
    const { fx, fy, d } = map.place(x + nx * push, y + ny * push, z + nz * push)
    const slope = Math.min(key.steepest, lean / Math.max(cos, key.flattest)) / map.scale
    return soft(map, fx, fy, d + key.bias / map.scale, slope)
  }
  return (x: number, y: number, z: number, cos: number, ax: number, ay: number, az: number) => {
    nx = ax
    ny = ay
    nz = az
    const lit = probe(solid, x, y, z, cos)
    if (!glass || !lit) return lit
    return lit * (1 - (1 - probe(glass, x, y, z, cos)) * (1 - through))
  }
}
