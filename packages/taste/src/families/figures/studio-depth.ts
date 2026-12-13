import { embeddedPngLimits } from "@airdesign/doom"
import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { type Faces, stride } from "./studio-scene.js"
import { fail } from "./scene-read.js"
import { partAt } from "./studio-anchors.js"
import { type Bounds, cover } from "./studio-floor.js"
import { type Cut, capped, clipper, gone, kept } from "./studio-section.js"

const layout = counts({ id: 18, vertex: 6, nx: 3, ny: 4, nz: 5 })

export const pixelCenter = 1 / 2
export const sampling = counts({
  maxSide: embeddedPngLimits.side - 1,
  pixels: 1600000,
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

export const pixel = counts({ channels: 4, alpha: 3, rgb: 3, max: 255 })

type Basis = { u: Point; v: Point; direction: Point }
export const camera: Basis = { u: [1, 0, 0], v: [0, 1, 0], direction: [0, 0, 1] }

function component(faces: Faces, i: number, direction: Point) {
  return faces[i]! * direction[0] + faces[i + 1]! * direction[1] + faces[i + 2]! * direction[2]
}

function extent(faces: Faces, { u, v }: Basis, cut?: Cut) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  const take = (px: number, py: number, pz: number) => {
    const x = px * u[0] + py * u[1] + pz * u[2],
      y = px * v[0] + py * v[1] + pz * v[2]
    x0 = Math.min(x, x0)
    x1 = Math.max(x, x1)
    y0 = Math.min(y, y0)
    y1 = Math.max(y, y1)
  }
  for (let at = 0; at < faces.length; at += stride) {
    if (!cut || cut.whole[partAt(faces[at + layout.id]! + 1)])
      for (let i = at; i < at + layout.id; i += layout.vertex) take(faces[i]!, faces[i + 1]!, faces[i + 2]!)
    else kept(faces, at, layout.vertex, cut, take)
  }
  return { x0, y0, x1, y1 }
}

export function sweep(
  faces: Faces,
  basis: Basis,
  resolution: number,
  clear?: Float32Array,
  around?: Bounds,
  shift: readonly [number, number] = [0, 0],
  seam?: Uint8Array,
  known?: Bounds,
  cut?: Cut,
) {
  const { u, v, direction: w } = basis
  const bounds = cover(known ?? extent(faces, basis, cut), around)
  const { x1, y1 } = bounds
  const span = Math.max(x1 - bounds.x0, y1 - bounds.y0)
  if (!(span > 0))
    return cut
      ? fail("studio", "the section removes the whole figure: move at or point toward the other way")
      : fail("parts", "the studio model has no visible extent")
  const scale =
      (resolution === 0
        ? Math.min(
            sampling.maxSide,
            Math.sqrt((sampling.pixels * span) / Math.max(Math.min(x1 - bounds.x0, y1 - bounds.y0), span / 2)),
          )
        : resolution) / span,
    width = Math.max(1, Math.ceil((x1 - bounds.x0) * scale)),
    height = Math.max(1, Math.ceil((y1 - bounds.y0) * scale))
  const x0 = bounds.x0 + shift[0] / scale,
    y0 = bounds.y0 + shift[1] / scale
  const sampleCount = width * height
  const depth = new Float32Array(sampleCount).fill(-Infinity)
  const visible = basis === camera
  const ids = new Uint32Array(visible ? sampleCount : 0)
  const normals = new Float32Array(visible ? pixel.rgb * sampleCount : 0)
  const seen = visible && clear ? sampleCount : 0
  const glassDepth = new Float32Array(seen).fill(-Infinity)
  const glassIds = new Uint32Array(seen)
  const glassNormals = new Float32Array(pixel.rgb * seen)
  const plane = cut && clipper(cut, u, v, w, x0, y0, scale)
  const caps = new Uint8Array(visible && plane ? sampleCount : 0)
  const { a: pa, b: pb, c: pc, k: pk } = plane ?? { a: 0, b: 0, c: 0, k: 0 }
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
    const open = cut !== undefined && !cut.whole[partAt(id + 1)]
    if (open && gone(faces, a, cut) && gone(faces, b, cut) && gone(faces, c, cut)) continue
    const back = open && !see && det < 0 ? 1 : 0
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
        const i = row * width + col
        if (seam && !seam[i]) continue
        const s = ((col - x) * ey - (row - y) * ex) / det,
          t = ((row - y) * dx - (col - x) * dy) / det,
          r = 1 - s - t
        if (s < -sampling.slack || t < -sampling.slack || r < -sampling.slack) continue
        const d = z + s * bz + t * cz
        if (d <= near[i]!) continue
        if (open && pa * col + pb * row + pc * d > pk) continue
        near[i] = d
        if (!visible) continue
        owner[i] = id + 1
        if (plane && !see) caps[i] = back
        else if (plane && see && open && det < 0 && d > depth[i]!) {
          depth[i] = d
          ids[i] = id + 1
          caps[i] = 1
        }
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
  if (plane) capped({ caps, depth, normals, width }, plane, cut.normal)
  for (let i = 0; i < seen; i++) if (glassDepth[i]! <= depth[i]!) glassIds[i] = 0
  return { width, height, x0, y0, x1, y1, depth, ids, normals, scale, front: glassIds, glassDepth, glassNormals, caps }
}

export type Pass = ReturnType<typeof sweep>
