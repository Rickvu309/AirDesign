import { counts } from "../../tree/index.js"

export type Box = [number, number, number, number, number, number]
export type Body = { part: number; box: Box; triangles: number[] }
type Bucket = { n: number; across: number; deep: number; x0: number; y0: number; cells: number[][] }

const grid = counts({
  samples: 64,
  buckets: 48,
  share: 4,
  nudge: 1.3e-4,
  lean: 0.7e-4,
  middle: 0.5,
  golden: 0.618034,
})
const slot = counts({ bx: 3, by: 4, bz: 5, cx: 6, cy: 7, cz: 8, nine: 9 })
const nine = slot.nine

function bucketOf(world: Float64Array, body: Body): Bucket {
  const [x0, y0, , x1, y1] = body.box
  const n = Math.max(1, Math.min(grid.buckets, Math.round(Math.sqrt(body.triangles.length / grid.share))))
  const across = (x1 - x0) / n || 1,
    deep = (y1 - y0) / n || 1
  const cells: number[][] = Array.from({ length: n * n }, () => [])
  for (const t of body.triangles) {
    const o = t * nine
    const lx = Math.min(world[o]!, world[o + slot.bx]!, world[o + slot.cx]!),
      hx = Math.max(world[o]!, world[o + slot.bx]!, world[o + slot.cx]!)
    const ly = Math.min(world[o + 1]!, world[o + slot.by]!, world[o + slot.cy]!),
      hy = Math.max(world[o + 1]!, world[o + slot.by]!, world[o + slot.cy]!)
    const last = Math.min(n - 1, Math.floor((hy - y0) / deep)),
      right = Math.min(n - 1, Math.floor((hx - x0) / across))
    for (let gy = Math.max(0, Math.floor((ly - y0) / deep)); gy <= last; gy++)
      for (let gx = Math.max(0, Math.floor((lx - x0) / across)); gx <= right; gx++) cells[gy * n + gx]!.push(t)
  }
  return { n, across, deep, x0, y0, cells }
}

function samplesOf(world: Float64Array, body: Body) {
  const areas = body.triangles.map((t) => {
    const o = t * nine
    const ax = world[o + slot.bx]! - world[o]!,
      ay = world[o + slot.by]! - world[o + 1]!,
      az = world[o + slot.bz]! - world[o + 2]!
    const bx = world[o + slot.cx]! - world[o]!,
      by = world[o + slot.cy]! - world[o + 1]!,
      bz = world[o + slot.cz]! - world[o + 2]!
    return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx] as const
  })
  const sizes = areas.map((normal) => Math.hypot(...normal))
  const total = sizes.reduce((sum, each) => sum + each, 0)
  const out: { at: [number, number, number]; normal: readonly number[] }[] = []
  if (!total) return out
  let k = 0,
    before = 0
  for (let n = 0; n < grid.samples; n++) {
    const goal = ((n + grid.middle) / grid.samples) * total
    while (k < sizes.length - 1 && before + sizes[k]! < goal) before += sizes[k++]!
    const f = Math.sqrt(Math.min(1, Math.max(0, (goal - before) / (sizes[k]! || 1)))),
      g = (n * grid.golden) % 1
    const o = body.triangles[k]! * nine
    const at = [0, 1, 2].map(
      (axis) =>
        (1 - f) * world[o + axis]! + f * (1 - g) * world[o + slot.bx + axis]! + f * g * world[o + slot.cx + axis]!,
    ) as [number, number, number]
    out.push({ at, normal: areas[k]!.map((each) => each / (sizes[k]! || 1)) })
  }
  return out
}

function enclosedIn(
  { n, across, deep, x0, y0, cells }: Bucket,
  world: Float64Array,
  px: number,
  py: number,
  pz: number,
) {
  const gx = Math.floor((px - x0) / across),
    gy = Math.floor((py - y0) / deep)
  if (gx < 0 || gy < 0 || gx >= n || gy >= n) return false
  let above = 0,
    below = 0
  for (const t of cells[gy * n + gx]!) {
    const q = t * nine
    const ux = world[q + slot.bx]! - world[q]!,
      uy = world[q + slot.by]! - world[q + 1]!,
      vx = world[q + slot.cx]! - world[q]!,
      vy = world[q + slot.cy]! - world[q + 1]!
    const det = ux * vy - uy * vx
    if (!det) continue
    const s = ((px - world[q]!) * vy - (py - world[q + 1]!) * vx) / det,
      r = ((py - world[q + 1]!) * ux - (px - world[q]!) * uy) / det
    if (s < 0 || r < 0 || s + r > 1) continue
    if (world[q + 2]! + s * (world[q + slot.bz]! - world[q + 2]!) + r * (world[q + slot.cz]! - world[q + 2]!) > pz)
      above++
    else below++
  }
  return above % 2 === 1 && below % 2 === 1
}

function insideShare(samples: ReturnType<typeof samplesOf>, host: Bucket, world: Float64Array, offset: number) {
  const { across, deep } = host
  const enclosed = (px: number, py: number, pz: number) => enclosedIn(host, world, px, py, pz)
  let inside = 0
  for (const { at, normal } of samples) {
    const px = at[0] + across * grid.nudge,
      py = at[1] + deep * grid.lean,
      pz = at[2]
    if (
      [1, -1].every((side) =>
        enclosed(px + side * offset * normal[0]!, py + side * offset * normal[1]!, pz + side * offset * normal[2]!),
      )
    )
      inside++
  }
  return samples.length ? inside / samples.length : 0
}

export function insideOf(world: Float64Array, bodies: readonly Body[], offset: number) {
  const buckets = new Map<number, Bucket>()
  const sampled = new Map<number, ReturnType<typeof samplesOf>>()
  return (mine: number, host: number) => {
    let bucket = buckets.get(host)
    if (!bucket) {
      bucket = bucketOf(world, bodies[host]!)
      buckets.set(host, bucket)
    }
    let samples = sampled.get(mine)
    if (!samples) {
      samples = samplesOf(world, bodies[mine]!)
      sampled.set(mine, samples)
    }
    return insideShare(samples, bucket, world, offset)
  }
}

export function pointInside(world: Float64Array, bodies: readonly Body[]) {
  const buckets = new Map<number, Bucket>()
  return (host: number, [x, y, z]: readonly number[]) => {
    let bucket = buckets.get(host)
    if (!bucket) {
      bucket = bucketOf(world, bodies[host]!)
      buckets.set(host, bucket)
    }
    return enclosedIn(bucket, world, x! + bucket.across * grid.nudge, y! + bucket.deep * grid.lean, z!)
  }
}
