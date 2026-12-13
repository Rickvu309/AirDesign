import { type Lens, pointAt } from "./studio-lens.js"
import { counts } from "../../tree/index.js"
import { type Camera, type Point, depthOf, project, viewOf } from "./camera.js"
import { cross, unit as normalize } from "./mesh-math.js"
import { type Faces, stride } from "./studio-scene.js"
import type { Cut } from "./studio-section.js"
import { type Pass, pixel, pixelCenter, sampling, sweep } from "./studio-depth.js"

const sky = counts({
  directions: 12,
  corners: 18,
  vertex: 6,
  resolution: 192,
  lowest: -0.2,
  push: 1.5,
  wrap: 0.1,
  share: 0.3,
  samples: 80_000,
  near: 0.02,
  lobe: 3,
  blur: 9,
  turn: 3,
  root: 5,
  box: 8,
  third: 4,
  around: 4,
})

type Occlusion = { strength: number; radius?: number | undefined }

function directions(camera: Camera) {
  const view = viewOf(camera)
  const golden = Math.PI * (sky.turn - Math.sqrt(sky.root))
  return Array.from({ length: sky.directions }, (_, k) => {
    const up = 1 - ((k + pixelCenter) / sky.directions) * (1 - sky.lowest)
    const around = Math.sqrt(1 - up * up)
    const world: Point = [Math.cos(k * golden) * around, Math.sin(k * golden) * around, up]
    const [x, y] = project(world, view)
    return normalize([x, y, depthOf(world, view)])
  })
}

function box(faces: Faces) {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  for (let a = 0; a < faces.length; a += stride)
    for (let i = a; i < a + sky.corners; i += sky.vertex)
      for (let j = 0; j < pixel.rgb; j++) {
        low[j] = Math.min(low[j]!, faces[i + j]!)
        high[j] = Math.max(high[j]!, faces[i + j]!)
      }
  return [low, high] as const
}

function maps(faces: Faces, camera: Camera, clear?: Float32Array, cut?: Cut) {
  const [low, high] = box(faces)
  const corners = Array.from({ length: sky.box }, (_, k): Point => [
    k & 1 ? high[0]! : low[0]!,
    k & 2 ? high[1]! : low[1]!,
    k & sky.third ? high[2]! : low[2]!,
  ])
  return directions(camera).map((w) => {
    const u = normalize(cross(w, Math.abs(w[1]) > sampling.parallel ? [1, 0, 0] : [0, 1, 0]))
    const v = cross(u, w)
    const across = corners.map((c) => c[0] * u[0] + c[1] * u[1] + c[2] * u[2]),
      along = corners.map((c) => c[0] * v[0] + c[1] * v[1] + c[2] * v[2])
    const known = { x0: Math.min(...across), x1: Math.max(...across), y0: Math.min(...along), y1: Math.max(...along) }
    const map = sweep(faces, { u, v, direction: w }, sky.resolution, clear, undefined, known, cut)
    return { u, v, w, ...map, push: sky.push / map.scale }
  })
}

function probe(views: ReturnType<typeof maps>, strength: number, radius: number) {
  const open = new Float64Array(views.length)
  return (x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Float32Array, at: number) => {
    let blocked = 0,
      total = 0
    for (let k = 0; k < views.length; k++) {
      const { u, v, w, x0, y0, depth, width, height, scale, push } = views[k]!
      const facing = nx * w[0] + ny * w[1] + nz * w[2] + sky.wrap
      open[k] = 0
      if (facing <= 0) continue
      const px = x + nx * push,
        py = y + ny * push,
        pz = z + nz * push
      const fx = (px * u[0] + py * u[1] + pz * u[2] - x0) * scale - pixelCenter
      const fy = (px * v[0] + py * v[1] + pz * v[2] - y0) * scale - pixelCenter
      const sx = Math.min(width - 1, Math.max(0, Math.floor(fx))),
        sy = Math.min(height - 1, Math.max(0, Math.floor(fy)))
      const ex = Math.min(width - 1, sx + 1),
        ey = Math.min(height - 1, sy + 1)
      const tx = Math.min(1, Math.max(0, fx - sx)),
        ty = Math.min(1, Math.max(0, fy - sy))
      const d = px * w[0] + py * w[1] + pz * w[2]
      const near = (i: number) => {
        const gap = depth[i]! - d
        return gap > 0 ? Math.max(0, 1 - (gap * gap) / (radius * radius)) : 0
      }
      const shade =
        (near(sy * width + sx) * (1 - tx) + near(sy * width + ex) * tx) * (1 - ty) +
        (near(ey * width + sx) * (1 - tx) + near(ey * width + ex) * tx) * ty
      open[k] = 1 - strength * shade
      total += facing
      blocked += facing * shade
    }
    let seen = 0,
      weight = 0
    const rx = 2 * nz * nx,
      ry = 2 * nz * ny,
      rz = 2 * nz * nz - 1
    for (let k = 0; k < views.length; k++) {
      const { w } = views[k]!
      const lean = rx * w[0] + ry * w[1] + rz * w[2] + sky.wrap
      if (lean <= 0 || !open[k]) continue
      const lobe = lean ** sky.lobe
      weight += lobe
      seen += lobe * open[k]!
    }
    const diffuse = total > 0 ? 1 - (strength * blocked) / total : 1
    out[at] = diffuse
    out[at + 1] = weight > 0 ? seen / weight : diffuse
  }
}

function smooth(
  field: Float32Array,
  owner: Uint32Array,
  level: Float32Array,
  cols: number,
  rows: number,
  tolerance: number,
) {
  const copy = new Float32Array(field.length)
  const pass = (count: number, lines: number, cell: (line: number, k: number) => number) => {
    copy.set(field)
    for (let line = 0; line < lines; line++) run(count, line, cell)
  }
  const run = (count: number, line: number, cell: (line: number, k: number) => number) => {
    for (let k = 0; k < count; k++) {
      const home = cell(line, k)
      if (!owner[home]) continue
      let a = 0,
        b = 0,
        total = 0
      for (let d = -sky.blur; d <= sky.blur; d++) {
        if (k + d < 0 || k + d >= count) continue
        const other = cell(line, k + d)
        if (owner[other] !== owner[home] || Math.abs(level[other]! - level[home]!) > tolerance) continue
        const weight = sky.blur + 1 - Math.abs(d)
        a += weight * copy[other * 2]!
        b += weight * copy[other * 2 + 1]!
        total += weight
      }
      field[home * 2] = a / total
      field[home * 2 + 1] = b / total
    }
  }
  pass(cols, rows, (r, c) => r * cols + c)
  pass(rows, cols, (c, r) => r * cols + c)
}

export function occlusion(
  scene: { faces: Faces; camera: Camera; cut?: Cut; lens?: Lens },
  pass: Pass,
  given: Occlusion,
  clear?: Float32Array,
) {
  if (!given.strength) return undefined
  const views = maps(scene.faces, scene.camera, clear, scene.cut)
  const span = Math.max(...views.map(({ x0, x1, y0, y1 }) => Math.max(x1 - x0, y1 - y0)))
  const radius = given.radius ?? span * sky.share
  const sample = probe(views, given.strength, radius)
  const { width, height, ids, depth, normals, x0, y0, scale } = pass
  const step = Math.max(1, Math.round(Math.sqrt((width * height) / sky.samples)))
  const cols = Math.ceil(width / step) + 1,
    rows = Math.ceil(height / step) + 1
  const field = new Float32Array(cols * rows * 2)
  const owner = new Uint32Array(cols * rows)
  const level = new Float32Array(cols * rows)
  const through = scene.lens && scene.lens.distance !== Infinity ? scene.lens : undefined
  const at = (x: number, y: number, i: number, out: Float32Array, slot: number) =>
    sample(
      ...pointAt(through, x0 + (x + pixelCenter) / scale, y0 + (y + pixelCenter) / scale, depth[i]!),
      depth[i]!,
      normals[i * pixel.rgb]!,
      normals[i * pixel.rgb + 1]!,
      normals[i * pixel.rgb + 2]!,
      out,
      slot,
    )
  for (let r = 0; r < rows; r++) {
    const y = Math.min(height - 1, r * step)
    for (let c = 0; c < cols; c++) {
      const x = Math.min(width - 1, c * step),
        i = y * width + x
      if (!ids[i]) continue
      owner[r * cols + c] = ids[i]!
      level[r * cols + c] = depth[i]!
      at(x, y, i, field, (r * cols + c) * 2)
    }
  }
  const tolerance = (sky.near * span + step / scale) * 2
  smooth(field, owner, level, cols, rows, tolerance)
  const exact = new Float32Array(2)
  return (x: number, y: number, i: number) => {
    const fx = x / step,
      fy = y / step
    const c = Math.min(cols - 2, Math.floor(fx)),
      r = Math.min(rows - 2, Math.floor(fy))
    const tx = fx - c,
      ty = fy - r
    let diffuse = 0,
      shine = 0,
      total = 0
    for (let k = 0; k < sky.around; k++) {
      const cell = (r + (k >> 1)) * cols + c + (k & 1)
      if (owner[cell] !== ids[i] || Math.abs(level[cell]! - depth[i]!) > tolerance) continue
      const weight = (k & 1 ? tx : 1 - tx) * (k >> 1 ? ty : 1 - ty) + Number.EPSILON
      diffuse += weight * field[cell * 2]!
      shine += weight * field[cell * 2 + 1]!
      total += weight
    }
    if (total > 0) {
      exact[0] = diffuse / total
      exact[1] = shine / total
    } else at(x, y, i, exact, 0)
    return exact
  }
}
