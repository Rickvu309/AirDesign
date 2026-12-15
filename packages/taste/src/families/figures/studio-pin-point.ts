import { counts, quote } from "../../tree/index.js"
import type { Flat, Point } from "./camera.js"
import { camera as front, sweep } from "./studio-depth.js"
import { partAt, surfaceAt, copyId } from "./studio-anchors.js"
import { stride, type Studio } from "./studio-scene.js"
import { eye, pointAt, projected, seenCut, viewDepths } from "./studio-lens.js"
import { seeThrough, showsThrough } from "./studio-ghost.js"

const spot = counts({ depth: 0.005, grid: 400, places: 1000, clear: 10 })
const corner = counts({ b: 6, c: 12, id: 18 })

type Axes = {
  readonly a0: number
  readonly a1: number
  readonly a2: number
  readonly b0: number
  readonly b1: number
  readonly b2: number
  readonly c0: number
  readonly c1: number
  readonly c2: number
  readonly mx: number
  readonly my: number
  readonly mz: number
}
export type Placement = { readonly at: (local: Point) => Point; readonly back: (screen: Point) => Point }

export function placement({ a0, a1, a2, b0, b1, b2, c0, c1, c2, mx, my, mz }: Axes, [sx, sy, sz]: Point): Placement {
  return {
    at: ([px, py, pz]) => [
      a0 * px * sx + b0 * py * sy + c0 * pz * sz + mx,
      a1 * px * sx + b1 * py * sy + c1 * pz * sz + my,
      a2 * px * sx + b2 * py * sy + c2 * pz * sz + mz,
    ],
    back: ([x, y, z]) => {
      const [qx, qy, qz] = [x - mx, y - my, z - mz]
      return [
        (a0 * qx + a1 * qy + a2 * qz) / sx,
        (b0 * qx + b1 * qy + b2 * qz) / sy,
        (c0 * qx + c1 * qy + c2 * qz) / sz,
      ]
    },
  }
}

const clearOf = (scene: Studio) => (part: number) => showsThrough(scene.surfaces[part])

const beyond = (cut: Studio["cut"], part: number, x: number, y: number, z: number) =>
  cut !== undefined && !cut.whole[part] && cut.normal[0] * x + cut.normal[1] * y + cut.normal[2] * z > cut.offset

type Wanted = { readonly part: number; readonly point: Point }

const opened = (scene: Studio) => (scene.lens && scene.lens.distance !== Infinity ? scene.lens : undefined)

function toView(scene: Studio, [x, y, z]: Point): Point {
  const lens = opened(scene)
  if (!lens) return [x, y, z]
  const { distance, center } = lens
  const k = distance / (distance - (z - center[2]))
  return [center[0] + (x - center[0]) * k, center[1] + (y - center[1]) * k, k]
}

function fromView(scene: Studio, [x, y, k]: Point): Point {
  const lens = opened(scene)
  if (!lens) return [x, y, k]
  const { distance, center } = lens
  return [center[0] + (x - center[0]) / k, center[1] + (y - center[1]) / k, center[2] + distance - distance / k]
}

function fronts(scene: Studio, wanted: readonly Wanted[]) {
  const { cut } = scene
  const lens = opened(scene)
  const faces = lens ? projected(scene.faces, lens) : scene.faces
  const clear = clearOf(scene)
  const near = wanted.map(() => -Infinity),
    owner = wanted.map(() => -1)
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let a = 0; a < faces.length; a += stride) {
    const ax = faces[a]!,
      ay = faces[a + 1]!,
      az = faces[a + 2]!
    const px = faces[a + corner.b]!,
      py = faces[a + corner.b + 1]!
    const qx = faces[a + corner.c]!,
      qy = faces[a + corner.c + 1]!
    const left = Math.min(ax, px, qx),
      right = Math.max(ax, px, qx),
      top = Math.min(ay, py, qy),
      bottom = Math.max(ay, py, qy)
    x0 = Math.min(x0, left)
    x1 = Math.max(x1, right)
    y0 = Math.min(y0, top)
    y1 = Math.max(y1, bottom)
    for (let k = 0; k < wanted.length; k++) {
      const { part: own, point } = wanted[k]!
      const x = point[0],
        y = point[1]
      if (x < left || x > right || y < top || y > bottom) continue
      const part = partAt(faces[a + corner.id]! + 1)
      if (part !== own && clear(surfaceAt(faces[a + corner.id]! + 1))) continue
      const bx = px - ax,
        by = py - ay,
        cx = qx - ax,
        cy = qy - ay
      const det = bx * cy - by * cx
      if (det === 0) continue
      const s = ((x - ax) * cy - (y - ay) * cx) / det,
        t = ((y - ay) * bx - (x - ax) * by) / det
      if (s < 0 || t < 0 || s + t > 1) continue
      const d = az + s * (faces[a + corner.b + 2]! - az) + t * (faces[a + corner.c + 2]! - az)
      if (d <= near[k]!) continue
      const [hx, hy, hz] = fromView(scene, [x, y, d])
      if (!beyond(cut, part, hx, hy, hz)) [near[k], owner[k]] = [d, part]
    }
  }
  const span = Math.max(x1 - x0, y1 - y0) * spot.depth
  return wanted.map(({ part, point }, k) => {
    const [x, y, z] = fromView(scene, point)
    const slack = lens ? span / point[2] : span
    const front = near[k] === -Infinity ? -Infinity : fromView(scene, [point[0], point[1], near[k]!])[2]
    if (beyond(cut, part, x, y, z)) return false
    const onCap =
      cut !== undefined &&
      !cut.whole[part] &&
      Math.abs(cut.normal[0] * x + cut.normal[1] * y + cut.normal[2] * z - cut.offset) <= slack
    if (onCap && front <= z + slack) return true
    return owner[k] === part && Math.abs(front - z) <= slack
  })
}

export function pinPoints(scene: Studio): readonly (Flat | undefined)[] {
  const wanted = scene.pins.flatMap(({ on, at }) => {
    if (at === undefined) return []
    const part = scene.names.indexOf(on)
    return [{ part, point: toView(scene, scene.places[part]!.at(at)) }]
  })
  if (!wanted.length) return scene.pins.map(() => undefined)
  const seen = fronts(scene, wanted)
  let k = 0
  return scene.pins.map(({ at }) => {
    if (at === undefined) return undefined
    const { point } = wanted[k]!
    const ahead = !opened(scene) || point[2] > 0
    return seen[k++] && ahead ? [point[0], point[1]] : undefined
  })
}

const rounded = (value: number) => Math.round(value * spot.places) / spot.places
const written = (point: Point) => `[${point.map((value) => String(rounded(value) || 0)).join(", ")}]`

function shownPass(scene: Studio) {
  const lens = opened(scene)
  const seen = eye(scene.lens)
  const frame = scene.lens && {
    ...(scene.lens.window ? { window: scene.lens.window } : {}),
    ...(seen ? { eye: seen } : {}),
  }
  const pass = sweep(
    lens ? projected(scene.faces, lens) : scene.faces,
    front,
    spot.grid,
    seeThrough(scene.surfaces),
    undefined,
    undefined,
    seenCut(lens, scene.cut),
    frame,
  )
  if (lens) viewDepths(lens, [pass.depth, pass.glassDepth])
  return pass
}

type Shown = ReturnType<typeof shownPass>

function occluders({ ids, depth, width, height, x0, x1, y0, y1 }: Shown, part: number) {
  const slack = Math.max(x1 - x0, y1 - y0) * spot.depth
  const mark = new Uint8Array(ids.length)
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++) {
      if (!ids[i] || partAt(ids[i]!) === part) continue
      for (let dy = -1; dy <= 1 && !mark[i]; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, ny] = [x + dx, y + dy]
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
          const j = ny * width + nx
          if (ids[j] && partAt(ids[j]!) === part && depth[i]! > depth[j]! + slack) {
            mark[i] = 1
            break
          }
        }
    }
  return mark
}

function clearance(pass: Shown, mark: Uint8Array) {
  const { width, height } = pass
  const far = new Float32Array(mark.length).fill(Infinity)
  const reach = (i: number, j: number, step: number) => {
    if (far[j]! + step < far[i]!) far[i] = far[j]! + step
  }
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++) {
      if (mark[i]) far[i] = 0
      if (x > 0) reach(i, i - 1, 1)
      if (y > 0) {
        reach(i, i - width, 1)
        if (x > 0) reach(i, i - width - 1, Math.SQRT2)
        if (x < width - 1) reach(i, i - width + 1, Math.SQRT2)
      }
    }
  for (let y = height - 1, i = mark.length - 1; y >= 0; y--)
    for (let x = width - 1; x >= 0; x--, i--) {
      if (x < width - 1) reach(i, i + 1, 1)
      if (y < height - 1) {
        reach(i, i + width, 1)
        if (x < width - 1) reach(i, i + width + 1, Math.SQRT2)
        if (x > 0) reach(i, i + width - 1, Math.SQRT2)
      }
    }
  return far
}

function nearestShown(scene: Studio, pass: Shown, part: number, wanted: Point) {
  const clear = clearOf(scene)
  const lens = opened(scene)
  const { ids, depth, width, x0, y0, scale, front: glass, glassDepth } = pass
  const room = clearance(pass, occluders(pass, part))
  const own = (i: number) => {
    const id = clear(part) ? glass[i] : ids[i]
    return id !== undefined && id > 0 && copyId(id - 1) === part
  }
  let widest = 0
  for (let i = 0; i < ids.length; i++) if (own(i)) widest = Math.max(widest, room[i]!)
  const need = Math.min(spot.clear, widest)
  let best: Point | undefined,
    least = Infinity
  for (let i = 0; i < ids.length; i++) {
    if (!own(i) || room[i]! < need) continue
    const z = clear(part) ? glassDepth[i]! : depth[i]!
    const here: Point = [
      ...pointAt(lens, x0 + ((i % width) + 1 / 2) / scale, y0 + (Math.floor(i / width) + 1 / 2) / scale, z),
      z,
    ]
    const far = (here[0] - wanted[0]) ** 2 + (here[1] - wanted[1]) ** 2 + (here[2] - wanted[2]) ** 2
    if (far < least) [least, best] = [far, here]
  }
  return best && scene.places[part]!.back(best)
}

export function pinPointNotes(scene: Studio): readonly string[] {
  const exact = pinPoints(scene)
  if (scene.pins.every(({ at }, index) => at === undefined || exact[index] !== undefined)) return []
  const pass = shownPass(scene)
  return scene.pins.flatMap(({ on, at }, index) => {
    if (at === undefined || exact[index] !== undefined) return []
    const part = scene.names.indexOf(on)
    const near = nearestShown(scene, pass, part, scene.places[part]!.at(at))
    const lead = `The point ${written(at)} pinned on ${quote(on)} is hidden or off its surface at this angle, so its dot falls back to where ${quote(on)} shows.`
    return [
      near
        ? `${lead} Pin at ${written(near)}, the nearest point of ${quote(on)} that shows clear of the parts in front, or turn the camera.`
        : `${lead} No point of ${quote(on)} shows: turn the camera.`,
    ]
  })
}
