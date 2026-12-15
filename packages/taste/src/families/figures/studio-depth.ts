import { embeddedPngLimits } from "@airdesign/doom"
import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { type Faces, stride } from "./studio-scene.js"
import { fail } from "./scene-read.js"
import { partAt, surfaceAt } from "./studio-anchors.js"
import { type Bounds, cover } from "./studio-floor.js"
import { type Cut, capped, clipper, gone, kept } from "./studio-section.js"
import { fillCut } from "./studio-cut-fill.js"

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
  tile: 16,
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

type Eye = { x: number; y: number; distance: number }

function skipping(seam: Uint8Array, width: number, height: number) {
  const line = width + 1
  const next = new Int32Array(height * line)
  const fill = (row: number) => {
    let ahead = width
    next[row * line + width] = width
    for (let col = width - 1; col >= 0; col--) {
      if (seam[row * width + col]) ahead = col
      next[row * line + col] = ahead
    }
  }
  for (let row = 0; row < height; row++) fill(row)
  const across = Math.ceil(width / sampling.tile) + 1,
    down = Math.ceil(height / sampling.tile) + 1
  const sums = new Int32Array(across * down)
  for (let i = 0; i < seam.length; i++)
    if (seam[i]) {
      const col = Math.floor((i % width) / sampling.tile) + 1,
        row = Math.floor(Math.floor(i / width) / sampling.tile) + 1
      sums[row * across + col]! += 1
    }
  for (let row = 1; row < down; row++)
    for (let col = 1; col < across; col++)
      sums[row * across + col]! +=
        sums[(row - 1) * across + col]! + sums[row * across + col - 1]! - sums[(row - 1) * across + col - 1]!
  const any = (left: number, right: number, top: number, bottom: number) => {
    const l = Math.floor(left / sampling.tile),
      r = Math.floor(right / sampling.tile) + 1,
      t = Math.floor(top / sampling.tile),
      b = Math.floor(bottom / sampling.tile) + 1
    return sums[b * across + r]! - sums[t * across + r]! - sums[b * across + l]! + sums[t * across + l]! > 0
  }
  return { next, any }
}

type Skip = ReturnType<typeof skipping>

type Target = { near: Float32Array; owner: Uint32Array; facing: Float32Array }
type Grid = { x0: number; y0: number; scale: number; width: number; height: number; visible: boolean }
type Section = {
  readonly cut: Cut
  readonly plane: ReturnType<typeof clipper>
  readonly caps: Uint8Array
  readonly solid: Target
  readonly behind?: Uint8Array
}

function triangle(
  faces: Faces,
  a: number,
  { u, v, direction: w }: Basis,
  { x0, y0, scale, width, height, visible }: Grid,
  { near, owner, facing }: Target,
  skip: Skip | undefined,
  work: number,
  see = false,
  section?: Section,
  eye?: Eye,
) {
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
  if (Math.abs(det) < sampling.minArea) return work
  const cut = section?.cut
  const open = cut !== undefined && !cut.whole[partAt(id + 1)]
  if (open && gone(faces, a, cut) && gone(faces, b, cut) && gone(faces, c, cut)) return work
  const back = open && !see && det > 0 ? 1 : 0
  const { a: pa, b: pb, c: pc, k: pk } = section?.plane ?? { a: 0, b: 0, c: 0, k: 0 }
  const caps = section?.caps
  const tie = 1 / scale
  const left = Math.max(0, Math.ceil(Math.min(x, bx, cx))),
    right = Math.min(width - 1, Math.floor(Math.max(x, bx, cx)))
  const top = Math.max(0, Math.ceil(Math.min(y, by, cy))),
    bottom = Math.min(height - 1, Math.floor(Math.max(y, by, cy)))
  if (skip && !(left <= right && top <= bottom && skip.any(left, right, top, bottom))) return work
  const next = skip?.next
  const line = width + 1
  for (let row = top; row <= bottom; row++) {
    if (next && next[row * line + left]! > right) continue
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
    if (!(start <= end)) continue
    const across = row - y,
      sx = across * ex,
      tx = across * dx,
      base = (row * width) | 0,
      jumps = (row * line) | 0,
      last = end | 0
    for (
      let col = next ? next[jumps + start]! : start | 0;
      col <= last;
      col = next ? next[jumps + col + 1]! : col + 1
    ) {
      const i = base + col
      const along = col - x
      const s = (along * ey - sx) / det,
        t = (tx - along * dy) / det,
        r = 1 - s - t
      if (s < -sampling.slack || t < -sampling.slack || r < -sampling.slack) continue
      const d = z + s * bz + t * cz
      if (back && section!.behind && !(pa * col + pb * row + pc * d > pk - tie)) section!.behind[i] = 1
      const other = caps && !see && owner[i] && partAt(owner[i]!) !== partAt(id + 1)
      if (d <= near[i]! - (other ? (back ? tie : caps[i] ? -tie : 0) : 0)) continue
      if (open && pa * col + pb * row + pc * d > pk - tie) continue
      near[i] = d
      if (!visible) continue
      owner[i] = id + 1
      if (caps && !see) caps[i] = back
      else if (caps && see && open && det > 0 && d > section!.solid.near[i]!) {
        section!.solid.near[i] = d
        section!.solid.owner[i] = id + 1
        caps[i] = 1
      }
      const nx = r * faces[a + layout.nx]! + s * faces[b + layout.nx]! + t * faces[c + layout.nx]!,
        ny = r * faces[a + layout.ny]! + s * faces[b + layout.ny]! + t * faces[c + layout.ny]!,
        nz = r * faces[a + layout.nz]! + s * faces[b + layout.nz]! + t * faces[c + layout.nz]!
      const away = eye
        ? nz * eye.distance <
          nx * (x0 + (col + pixelCenter) / scale - eye.x) + ny * (y0 + (row + pixelCenter) / scale - eye.y)
        : nz < 0
      const inv = (away ? -1 : 1) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
      facing[pixel.rgb * i] = nx * inv
      facing[pixel.rgb * i + 1] = ny * inv
      facing[pixel.rgb * i + 2] = nz * inv
    }
  }
  return work
}

export function sweep(
  faces: Faces,
  basis: Basis,
  resolution: number,
  clear?: Float32Array,
  around?: Bounds,
  known?: Bounds,
  cut?: Cut,
  frame?: { window?: Bounds; eye?: Eye },
) {
  const bounds = frame?.window ?? cover(known ?? extent(faces, basis, cut), around)
  const eye = frame?.eye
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
  const { x0, y0 } = bounds
  const sampleCount = width * height
  const visible = basis === camera
  const seen = visible && clear ? sampleCount : 0
  const solid: Target = {
    near: new Float32Array(sampleCount).fill(-Infinity),
    owner: new Uint32Array(visible ? sampleCount : 0),
    facing: new Float32Array(visible ? pixel.rgb * sampleCount : 0),
  }
  const glass: Target = {
    near: new Float32Array(seen).fill(-Infinity),
    owner: new Uint32Array(seen),
    facing: new Float32Array(pixel.rgb * seen),
  }
  const grid: Grid = { x0, y0, scale, width, height, visible }
  const plane = cut && clipper(cut, basis.u, basis.v, basis.direction, x0, y0, scale)
  const caps = new Uint8Array(visible && plane ? sampleCount : 0)
  const behind = plane ? new Uint8Array(sampleCount) : undefined
  const section = cut && plane ? { cut, plane, caps, solid, ...(behind ? { behind } : {}) } : undefined
  let work = 0
  for (let a = 0; a < faces.length; a += stride) {
    const see = clear !== undefined && clear[surfaceAt(faces[a + layout.id]! + 1)]! > 0
    if (see && !visible) continue
    work = triangle(faces, a, basis, grid, see ? glass : solid, undefined, work, see, section, eye)
  }
  const { near: depth, owner: ids, facing: normals } = solid
  let focused: Uint8Array | undefined, only: Skip | undefined
  if (plane)
    fillCut({
      faces,
      cut,
      plane,
      width,
      solid,
      caps,
      clear,
      behind: behind!,
      draw: (a, target, cutting, focus) => {
        if (focus !== focused) [focused, only] = [focus, skipping(focus, width, height)]
        work = triangle(faces, a, basis, grid, target, only, work, false, cutting, eye)
      },
    })
  if (plane) capped({ caps, depth, normals, width }, plane, cut.facing ?? cut.normal)
  for (let i = 0; i < seen; i++) if (glass.near[i]! <= depth[i]!) glass.owner[i] = 0
  return {
    width,
    height,
    x0,
    y0,
    x1,
    y1,
    depth,
    ids,
    normals,
    scale,
    front: glass.owner,
    glassDepth: glass.near,
    glassNormals: glass.facing,
    caps,
  }
}

export type Pass = ReturnType<typeof sweep>

export function resampler(faces: Faces, pass: Pass, seam: Uint8Array, clear?: Float32Array, cut?: Cut, eye?: Eye) {
  const { width, height, scale } = pass
  const count = width * height
  const seen = clear ? count : 0
  const solid: Target = {
    near: new Float32Array(count),
    owner: new Uint32Array(count),
    facing: new Float32Array(pixel.rgb * count),
  }
  const glass: Target = {
    near: new Float32Array(seen),
    owner: new Uint32Array(seen),
    facing: new Float32Array(pixel.rgb * seen),
  }
  const caps = new Uint8Array(cut ? count : 0)
  const behind = new Uint8Array(cut ? count : 0)
  const skip = skipping(seam, width, height)
  const spots: number[] = []
  for (let i = 0; i < count; i++) if (seam[i]) spots.push(i)
  return (shift: readonly [number, number]): Pass => {
    for (const i of spots) {
      solid.near[i] = -Infinity
      solid.owner[i] = 0
      if (cut) caps[i] = behind[i] = 0
      if (!seen) continue
      glass.near[i] = -Infinity
      glass.owner[i] = 0
    }
    const grid: Grid = {
      x0: pass.x0 + shift[0] / scale,
      y0: pass.y0 + shift[1] / scale,
      scale,
      width,
      height,
      visible: true,
    }
    const plane = cut && clipper(cut, camera.u, camera.v, camera.direction, grid.x0, grid.y0, scale)
    const section = cut && plane ? { cut, plane, caps, solid, behind } : undefined
    let work = 0
    for (let a = 0; a < faces.length; a += stride) {
      const see = clear !== undefined && clear[surfaceAt(faces[a + layout.id]! + 1)]! > 0
      work = triangle(faces, a, camera, grid, see ? glass : solid, skip, work, see, section, eye)
    }
    let focused: Uint8Array | undefined, only: Skip | undefined
    if (plane)
      fillCut({
        faces,
        cut,
        plane,
        width,
        solid,
        caps,
        clear,
        pixels: spots,
        behind,
        draw: (a, target, cutting, focus) => {
          if (focus !== focused) [focused, only] = [focus, skipping(focus, width, height)]
          work = triangle(faces, a, camera, grid, target, only, work, false, cutting, eye)
        },
      })
    if (plane) capped({ caps, depth: solid.near, normals: solid.facing, width }, plane, cut.facing ?? cut.normal)
    if (seen) for (const i of spots) if (glass.near[i]! <= solid.near[i]!) glass.owner[i] = 0
    return {
      ...pass,
      ...grid,
      depth: solid.near,
      ids: solid.owner,
      normals: solid.facing,
      front: glass.owner,
      glassDepth: glass.near,
      glassNormals: glass.facing,
      caps,
    }
  }
}
