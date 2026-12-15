import { counts } from "../../tree/index.js"
import { type Faces, stride } from "./studio-scene.js"
import { surfaceAt } from "./studio-anchors.js"

const { axes, second } = counts({ axes: 3, second: 6 })
const build = counts({
  bins: 12,
  leaf: 4,
  stack: 96,
  vertex: 6,
  corner: 3,
  box: 6,
  triangle: 9,
  id: 18,
  eps: 1e-9,
  split: 0.12,
  depth: 12,
})

export type Hit = { t: number; triangle: number }

export type Tree = {
  readonly triangles: Float32Array
  readonly normals: Float32Array
  readonly parts: Int32Array
  readonly ids: Int32Array
  readonly boxes: Float32Array
  readonly links: Int32Array
  readonly counts: Int32Array
  readonly low: readonly [number, number, number]
  readonly high: readonly [number, number, number]
}

function soupOf(faces: Faces, skip: (part: number) => boolean) {
  const all = faces.length / stride
  let low = Infinity,
    high = -Infinity
  for (let i = 0; i < faces.length; i += stride)
    for (let v = 0; v < build.corner; v++)
      for (let j = 0; j < axes; j++) {
        low = Math.min(low, faces[i + v * build.vertex + j]!)
        high = Math.max(high, faces[i + v * build.vertex + j]!)
      }
  const longest = ((high - low) * build.split) ** 2
  const points: number[] = [],
    ids: number[] = []
  const add = (t: readonly number[], id: number, depth: number) => {
    const ab = (t[axes]! - t[0]!) ** 2 + (t[axes + 1]! - t[1]!) ** 2 + (t[axes + 2]! - t[2]!) ** 2,
      bc = (t[second]! - t[axes]!) ** 2 + (t[second + 1]! - t[axes + 1]!) ** 2 + (t[second + 2]! - t[axes + 2]!) ** 2,
      ca = (t[0]! - t[second]!) ** 2 + (t[1]! - t[second + 1]!) ** 2 + (t[2]! - t[second + 2]!) ** 2
    const most = Math.max(ab, bc, ca)
    if (most <= longest || depth >= build.depth) {
      points.push(...t)
      ids.push(id)
      return
    }
    const turn = most === ab ? 0 : most === bc ? 1 : 2
    const r = [...t.slice(turn * axes), ...t.slice(0, turn * axes)]
    const m = [(r[0]! + r[axes]!) / 2, (r[1]! + r[axes + 1]!) / 2, (r[2]! + r[axes + 2]!) / 2]
    add([r[0]!, r[1]!, r[2]!, ...m, r[second]!, r[second + 1]!, r[second + 2]!], id, depth + 1)
    add([...m, r[axes]!, r[axes + 1]!, r[axes + 2]!, r[second]!, r[second + 1]!, r[second + 2]!], id, depth + 1)
  }
  for (let f = 0; f < all; f++) {
    const at = f * stride
    const id = faces[at + build.id]! + 1
    if (skip(surfaceAt(id))) continue
    add(
      [0, 1, 2].flatMap((v) => [
        faces[at + v * build.vertex]!,
        faces[at + v * build.vertex + 1]!,
        faces[at + v * build.vertex + 2]!,
      ]),
      id,
      0,
    )
  }
  return { points: Float64Array.from(points), ids }
}

export function treeOf(faces: Faces, skip: (part: number) => boolean): Tree {
  const soup = soupOf(faces, skip)
  const n = soup.ids.length
  const center = new Float64Array(n * axes),
    lo = new Float64Array(n * axes),
    hi = new Float64Array(n * axes)
  for (let k = 0; k < n; k++) {
    const at = k * build.triangle
    for (let j = 0; j < axes; j++) {
      const a = soup.points[at + j]!,
        b = soup.points[at + axes + j]!,
        c = soup.points[at + second + j]!
      lo[k * axes + j] = Math.min(a, b, c)
      hi[k * axes + j] = Math.max(a, b, c)
      center[k * axes + j] = (lo[k * axes + j]! + hi[k * axes + j]!) / 2
    }
  }
  const order = Int32Array.from({ length: n }, (_, k) => k)
  const boxes: number[] = [],
    links: number[] = [],
    sizes: number[] = []
  const binLo = new Float64Array(build.bins * axes),
    binHi = new Float64Array(build.bins * axes),
    binCount = new Int32Array(build.bins)
  const area = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    const dx = x1 - x0,
      dy = y1 - y0,
      dz = z1 - z0
    return dx < 0 ? 0 : dx * dy + dy * dz + dz * dx
  }
  const node = (first: number, count: number): number => {
    const at = sizes.length
    sizes.push(0)
    links.push(0)
    let bx0 = Infinity,
      by0 = Infinity,
      bz0 = Infinity,
      bx1 = -Infinity,
      by1 = -Infinity,
      bz1 = -Infinity,
      cx0 = Infinity,
      cy0 = Infinity,
      cz0 = Infinity,
      cx1 = -Infinity,
      cy1 = -Infinity,
      cz1 = -Infinity
    for (let k = first; k < first + count; k++) {
      const t = order[k]! * axes
      bx0 = Math.min(bx0, lo[t]!)
      by0 = Math.min(by0, lo[t + 1]!)
      bz0 = Math.min(bz0, lo[t + 2]!)
      bx1 = Math.max(bx1, hi[t]!)
      by1 = Math.max(by1, hi[t + 1]!)
      bz1 = Math.max(bz1, hi[t + 2]!)
      cx0 = Math.min(cx0, center[t]!)
      cy0 = Math.min(cy0, center[t + 1]!)
      cz0 = Math.min(cz0, center[t + 2]!)
      cx1 = Math.max(cx1, center[t]!)
      cy1 = Math.max(cy1, center[t + 1]!)
      cz1 = Math.max(cz1, center[t + 2]!)
    }
    boxes.push(bx0, by0, bz0, bx1, by1, bz1)
    const leaf = () => {
      links[at] = first
      sizes[at] = count
      return at
    }
    if (count <= build.leaf) return leaf()
    const spans = [cx1 - cx0, cy1 - cy0, cz1 - cz0]
    const starts = [cx0, cy0, cz0]
    let best = Infinity,
      bestAxis = -1,
      bestSplit = 0
    for (let axis = 0; axis < axes; axis++) {
      const span = spans[axis]!
      if (span <= build.eps) continue
      binLo.fill(Infinity)
      binHi.fill(-Infinity)
      binCount.fill(0)
      const scale = build.bins / span
      for (let k = first; k < first + count; k++) {
        const t = order[k]! * axes
        const b = Math.min(build.bins - 1, Math.floor((center[t + axis]! - starts[axis]!) * scale))
        binCount[b]!++
        for (let j = 0; j < axes; j++) {
          binLo[b * axes + j] = Math.min(binLo[b * axes + j]!, lo[t + j]!)
          binHi[b * axes + j] = Math.max(binHi[b * axes + j]!, hi[t + j]!)
        }
      }
      const leftArea = new Float64Array(build.bins),
        leftCount = new Int32Array(build.bins)
      let x0 = Infinity,
        y0 = Infinity,
        z0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity,
        z1 = -Infinity,
        c = 0
      for (let b = 0; b < build.bins - 1; b++) {
        c += binCount[b]!
        x0 = Math.min(x0, binLo[b * axes]!)
        y0 = Math.min(y0, binLo[b * axes + 1]!)
        z0 = Math.min(z0, binLo[b * axes + 2]!)
        x1 = Math.max(x1, binHi[b * axes]!)
        y1 = Math.max(y1, binHi[b * axes + 1]!)
        z1 = Math.max(z1, binHi[b * axes + 2]!)
        leftArea[b] = area(x0, y0, z0, x1, y1, z1)
        leftCount[b] = c
      }
      x0 = y0 = z0 = Infinity
      x1 = y1 = z1 = -Infinity
      c = 0
      for (let b = build.bins - 1; b > 0; b--) {
        c += binCount[b]!
        x0 = Math.min(x0, binLo[b * axes]!)
        y0 = Math.min(y0, binLo[b * axes + 1]!)
        z0 = Math.min(z0, binLo[b * axes + 2]!)
        x1 = Math.max(x1, binHi[b * axes]!)
        y1 = Math.max(y1, binHi[b * axes + 1]!)
        z1 = Math.max(z1, binHi[b * axes + 2]!)
        const cost = leftArea[b - 1]! * leftCount[b - 1]! + area(x0, y0, z0, x1, y1, z1) * c
        if (leftCount[b - 1]! && c && cost < best) {
          best = cost
          bestAxis = axis
          bestSplit = starts[axis]! + (b * span) / build.bins
        }
      }
    }
    if (bestAxis < 0 || best >= area(bx0, by0, bz0, bx1, by1, bz1) * count) return leaf()
    let i = first,
      j = first + count - 1
    while (i <= j) {
      if (center[order[i]! * axes + bestAxis]! < bestSplit) i++
      else {
        const swap = order[i]!
        order[i] = order[j]!
        order[j] = swap
        j--
      }
    }
    const leftCount = i - first
    if (!leftCount || leftCount === count) return leaf()
    node(first, leftCount)
    links[at] = node(i, count - leftCount)
    sizes[at] = -1 - bestAxis
    return at
  }
  if (n) node(0, n)
  const triangles = new Float32Array(n * build.triangle),
    normals = new Float32Array(n * axes),
    parts = new Int32Array(n),
    ids = new Int32Array(n)
  for (let k = 0; k < n; k++) {
    const at = order[k]! * build.triangle
    const o = k * build.triangle
    for (let j = 0; j < axes; j++) {
      const a = soup.points[at + j]!
      triangles[o + j] = a
      triangles[o + axes + j] = soup.points[at + axes + j]! - a
      triangles[o + second + j] = soup.points[at + second + j]! - a
    }
    const e1x = triangles[o + axes]!,
      e1y = triangles[o + (axes + 1)]!,
      e1z = triangles[o + (axes + 2)]!,
      e2x = triangles[o + second]!,
      e2y = triangles[o + (second + 1)]!,
      e2z = triangles[o + (second + 2)]!
    const nx = e1y * e2z - e1z * e2y,
      ny = e1z * e2x - e1x * e2z,
      nz = e1x * e2y - e1y * e2x
    const len = Math.hypot(nx, ny, nz) || 1
    normals[k * axes] = nx / len
    normals[k * axes + 1] = ny / len
    normals[k * axes + 2] = nz / len
    ids[k] = soup.ids[order[k]!]!
    parts[k] = surfaceAt(ids[k]!)
  }
  return {
    triangles,
    normals,
    parts,
    ids,
    boxes: Float32Array.from(boxes),
    links: Int32Array.from(links),
    counts: Int32Array.from(sizes),
    low: n ? [boxes[0]!, boxes[1]!, boxes[2]!] : [0, 0, 0],
    high: n ? [boxes[axes]!, boxes[axes + 1]!, boxes[axes + 2]!] : [0, 0, 0],
  }
}

const stack = new Int32Array(build.stack)

export function cast(
  tree: Tree,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  far: number,
  any: boolean,
  hit: Hit,
  skip?: Uint8Array,
): boolean {
  const { triangles: tri, boxes, links, counts: sizes } = tree
  if (!sizes.length) return false
  const ix = 1 / dx,
    iy = 1 / dy,
    iz = 1 / dz
  let best = far,
    found = -1,
    top = 0
  stack[top++] = 0
  while (top) {
    const at = stack[--top]!
    const b = at * build.box
    let t0 = (boxes[b]! - ox) * ix,
      t1 = (boxes[b + axes]! - ox) * ix
    let near = Math.min(t0, t1),
      out = Math.max(t0, t1)
    t0 = (boxes[b + 1]! - oy) * iy
    t1 = (boxes[b + (axes + 1)]! - oy) * iy
    near = Math.max(near, Math.min(t0, t1))
    out = Math.min(out, Math.max(t0, t1))
    t0 = (boxes[b + 2]! - oz) * iz
    t1 = (boxes[b + (axes + 2)]! - oz) * iz
    near = Math.max(near, Math.min(t0, t1))
    out = Math.min(out, Math.max(t0, t1))
    if (out < Math.max(near, 0) || near > best) continue
    const size = sizes[at]!
    if (size < 0) {
      const axis = -1 - size
      const negative = axis === 0 ? dx < 0 : axis === 1 ? dy < 0 : dz < 0
      if (negative) {
        stack[top++] = at + 1
        stack[top++] = links[at]!
      } else {
        stack[top++] = links[at]!
        stack[top++] = at + 1
      }
      continue
    }
    for (let k = links[at]!, end = k + size; k < end; k++) {
      const o = k * build.triangle
      const e1x = tri[o + axes]!,
        e1y = tri[o + (axes + 1)]!,
        e1z = tri[o + (axes + 2)]!,
        e2x = tri[o + second]!,
        e2y = tri[o + (second + 1)]!,
        e2z = tri[o + (second + 2)]!
      const px = dy * e2z - dz * e2y,
        py = dz * e2x - dx * e2z,
        pz = dx * e2y - dy * e2x
      const det = e1x * px + e1y * py + e1z * pz
      if (det > -build.eps && det < build.eps) continue
      const inv = 1 / det
      const sx = ox - tri[o]!,
        sy = oy - tri[o + 1]!,
        sz = oz - tri[o + 2]!
      const u = (sx * px + sy * py + sz * pz) * inv
      if (u < 0 || u > 1) continue
      const qx = sy * e1z - sz * e1y,
        qy = sz * e1x - sx * e1z,
        qz = sx * e1y - sy * e1x
      const v = (dx * qx + dy * qy + dz * qz) * inv
      if (v < 0 || u + v > 1) continue
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv
      if (t <= 0 || t >= best || skip?.[k]) continue
      best = t
      found = k
      if (any) {
        hit.t = t
        hit.triangle = k
        return true
      }
    }
  }
  if (found < 0) return false
  hit.t = best
  hit.triangle = found
  return true
}
