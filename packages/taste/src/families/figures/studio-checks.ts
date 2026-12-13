import { counts, quote } from "../../tree/index.js"
import { viewOf } from "./camera.js"
import type { FigureProblem } from "./checks.js"
import { figureCaps } from "./facts.js"
import { type Studio, stride } from "./studio-scene.js"
import { seated } from "./studio-seat.js"
import { studioView } from "./studio-view.js"

const grid = counts({
  cells: 96,
  rim: 2,
  spacing: 1,
  opaque: 0.1,
  samples: 64,
  held: 0.5,
  buried: 0.98,
  large: 0.15,
  nearest: 400,
  listed: 3,
  named: 8,
  percent: 100,
  buckets: 48,
  share: 4,
  nudge: 1.3e-4,
  lean: 0.7e-4,
  ground: 1,
  head: 0.5,
  marker: 0.03,
  face: 0.5,
})
const span = figureCaps.parts + 1
const slot = counts({
  bx: 3,
  by: 4,
  bz: 5,
  cx: 6,
  cy: 7,
  cz: 8,
  upper: 3,
  corners: 3,
  second: 6,
  third: 12,
  id: 18,
  nine: 9,
})
const corners = [0, slot.second, slot.third] as const
const idAt = slot.id
const nine = slot.nine

type Box = [number, number, number, number, number, number]
type Body = { part: number; box: Box; triangles: number[] }
type Bucket = { n: number; across: number; deep: number; x0: number; y0: number; cells: number[][] }

type StudioProblem = {
  readonly code: Extract<FigureProblem["code"], "figure-floating" | "figure-buried">
  readonly says: string
}

const empty = (): Box => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
const round = (value: number) => Number(value.toPrecision(2))
const named = (names: readonly string[]) =>
  names.length === 1
    ? quote(names[0]!)
    : names.slice(0, grid.named).map(quote).join(", ") +
      (names.length > grid.named ? ` and ${String(names.length - grid.named)} more` : "")

function worldOf(scene: Studio) {
  const { sinA, cosA, sinE, cosE } = viewOf(scene.camera)
  const { faces } = scene
  const out = new Float64Array((faces.length / stride) * nine)
  for (let t = 0, o = 0; t < faces.length; t += stride)
    for (const c of corners) {
      const vx = faces[t + c]!,
        vy = faces[t + c + 1]!,
        vz = faces[t + c + 2]!
      out[o++] = sinA * vx + cosA * sinE * vy + cosA * cosE * vz
      out[o++] = -cosA * vx + sinA * sinE * vy + sinA * cosE * vz
      out[o++] = -cosE * vy + sinE * vz
    }
  return out
}

function bodiesOf(scene: Studio, world: Float64Array) {
  const index = new Map<number, number>()
  const bodies: Body[] = []
  const owner = new Int32Array(scene.faces.length / stride)
  for (let t = 0; t < owner.length; t++) {
    const key = scene.faces[t * stride + idAt]!
    let at = index.get(key)
    if (at === undefined) {
      at = bodies.length
      index.set(key, at)
      bodies.push({ part: key % span, box: empty(), triangles: [] })
    }
    owner[t] = at
    const body = bodies[at]!
    body.triangles.push(t)
    for (let k = 0; k < nine; k += slot.corners)
      for (let axis = 0; axis < slot.corners; axis++) {
        const value = world[t * nine + k + axis]!
        if (value < body.box[axis]!) body.box[axis] = value
        if (value > body.box[axis + slot.upper]!) body.box[axis + slot.upper] = value
      }
  }
  return { bodies, owner }
}

function voxels(world: Float64Array, owner: Int32Array, all: Box, cell: number, join: (a: number, b: number) => void) {
  const sx = Math.ceil((all[slot.upper] - all[0]) / cell) + 2 * grid.rim,
    sy = Math.ceil((all[slot.upper + 1]! - all[1]) / cell) + 2 * grid.rim,
    sz = Math.ceil((all[slot.upper + 2]! - all[2]) / cell) + 2 * grid.rim
  const cells = new Int32Array(sx * sy * sz).fill(-1)
  const filled: number[] = []
  const inverse = 1 / cell,
    ox = grid.rim - all[0] * inverse,
    oy = grid.rim - all[1] * inverse,
    oz = grid.rim - all[2] * inverse
  const mark = (x: number, y: number, z: number, body: number) => {
    const i = (Math.floor(z * inverse + oz) * sy + Math.floor(y * inverse + oy)) * sx + Math.floor(x * inverse + ox)
    const was = cells[i]!
    if (was === -1) {
      cells[i] = body
      filled.push(i)
    } else if (was !== body) join(was, body)
  }
  const reach = cell * grid.spacing
  for (let t = 0; t < owner.length; t++) {
    const o = t * nine,
      body = owner[t]!
    const ax = world[o]!,
      ay = world[o + 1]!,
      az = world[o + 2]!,
      bx = world[o + slot.bx]!,
      by = world[o + slot.by]!,
      bz = world[o + slot.bz]!,
      cx = world[o + slot.cx]!,
      cy = world[o + slot.cy]!,
      cz = world[o + slot.cz]!
    const longest = Math.max(
      Math.abs(bx - ax) + Math.abs(by - ay) + Math.abs(bz - az),
      Math.abs(cx - ax) + Math.abs(cy - ay) + Math.abs(cz - az),
      Math.abs(cx - bx) + Math.abs(cy - by) + Math.abs(cz - bz),
    )
    if (longest < reach) {
      mark((ax + bx + cx) / slot.corners, (ay + by + cy) / slot.corners, (az + bz + cz) / slot.corners, body)
      continue
    }
    const steps = Math.ceil(longest / reach)
    for (let i = 0; i <= steps; i++)
      for (let j = 0; i + j <= steps; j++) {
        const s = i / steps,
          u = j / steps,
          r = 1 - s - u
        mark(r * ax + s * bx + u * cx, r * ay + s * by + u * cy, r * az + s * bz + u * cz, body)
      }
  }
  const plane = sx * sy
  const steps = [1, sx - 1, sx, sx + 1, plane - sx - 1, plane - sx, plane - sx + 1, plane - 1, plane, plane + 1]
  steps.push(plane + sx - 1, plane + sx, plane + sx + 1)
  for (const i of filled) {
    const body = cells[i]!
    for (const step of steps) {
      const other = cells[i + step]!
      if (other !== -1 && other !== body && other !== undefined) join(body, other)
    }
  }
  return { cells, filled, dims: [sx, sy, sz] as const }
}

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

function insideShare(world: Float64Array, body: Body, host: Bucket) {
  const { n, across, deep, x0, y0, cells } = host
  const step = Math.max(1, Math.floor(body.triangles.length / grid.samples))
  let inside = 0,
    total = 0
  for (let k = 0; k < body.triangles.length; k += step) {
    const o = body.triangles[k]! * nine
    const ax = world[o + slot.bx]! - world[o]!,
      ay = world[o + slot.by]! - world[o + 1]!,
      az = world[o + slot.bz]! - world[o + 2]!
    const bx = world[o + slot.cx]! - world[o]!,
      by = world[o + slot.cy]! - world[o + 1]!,
      bz = world[o + slot.cz]! - world[o + 2]!
    const area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx)
    if (!area) continue
    total += area
    const px = (world[o]! + world[o + slot.bx]! + world[o + slot.cx]!) / slot.corners + across * grid.nudge,
      py = (world[o + 1]! + world[o + slot.by]! + world[o + slot.cy]!) / slot.corners + deep * grid.lean,
      pz = (world[o + 2]! + world[o + slot.bz]! + world[o + slot.cz]!) / slot.corners
    const gx = Math.floor((px - x0) / across),
      gy = Math.floor((py - y0) / deep)
    if (gx < 0 || gy < 0 || gx >= n || gy >= n) continue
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
    if (above % 2 && below % 2) inside += area
  }
  return total ? inside / total : 0
}

const within = (outer: Box, inner: Box, slack: number) =>
  [0, 1, 2].every(
    (axis) => inner[axis]! >= outer[axis]! - slack && inner[axis + slot.upper]! <= outer[axis + slot.upper]! + slack,
  )

function gapOf(
  { cells, filled, dims }: ReturnType<typeof voxels>,
  island: Int32Array,
  which: number,
  cell: number,
  boxes: { own: Box; all: Box; of: (body: number) => Box },
) {
  const mine: number[] = [],
    theirs: number[] = []
  for (const i of filled) (island[cells[i]!] === which ? mine : theirs).push(i)
  const [sx, sy] = dims
  const at = (i: number) => [i % sx, Math.floor(i / sx) % sy, Math.floor(i / (sx * sy))] as const
  const pick = (list: readonly number[]) => {
    const step = Math.max(1, Math.floor(list.length / grid.nearest))
    const out: number[] = []
    for (let k = 0; k < list.length; k += step) out.push(list[k]!)
    return out
  }
  const a = pick(mine),
    b = pick(theirs)
  const drop = boxes.own[2] - boxes.all[2]
  let best = { far: (drop / cell) ** 2, near: boxes.all, move: [0, 0, -drop] }
  for (const i of a) {
    const p = at(i)
    for (const j of b) {
      const q = at(j)
      const far = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2
      if (far < best.far)
        best = {
          far,
          near: boxes.of(cells[j]!),
          move: [q[0] - p[0], q[1] - p[1], q[2] - p[2]].map((each) => each * cell),
        }
    }
  }
  const { own } = boxes,
    { near } = best
  const apart = [0, 1, 2].map((axis) =>
    own[axis]! > near[axis + slot.upper]!
      ? near[axis + slot.upper]! - own[axis]!
      : own[axis + slot.upper]! < near[axis]!
        ? near[axis]! - own[axis + slot.upper]!
        : 0,
  )
  const across = apart.filter((each) => each !== 0)
  const move = across.length === 1 && near !== boxes.all ? apart : best.move
  const ground = near === boxes.all
  const exact = ground ? [0, 0, -drop] : move
  return { gap: Math.hypot(...exact), move: exact.map(round), ...(ground ? {} : { near }) }
}

function across(a: Box, b: Box) {
  const span = (axis: number, box: Box) => box[axis + slot.upper]! - box[axis]!
  const shared = (axis: number) => Math.min(a[axis + slot.upper]!, b[axis + slot.upper]!) - Math.max(a[axis]!, b[axis]!)
  return [0, 1, 2].some((axis) => {
    const [u, v] = [0, 1, 2].filter((each) => each !== axis) as [number, number]
    if (shared(axis) > 0 || shared(u) <= 0 || shared(v) <= 0) return false
    const least = Math.min(span(u, a) * span(v, a), span(u, b) * span(v, b))
    return shared(u) * shared(v) >= least * grid.face
  })
}

function wall(world: Float64Array, body: Body, from: readonly number[], axis: number, sign: number) {
  let nearest = Infinity
  for (const t of body.triangles) {
    const o = t * nine
    const [u, v] = [0, 1, 2].filter((each) => each !== axis) as [number, number]
    const ax = world[o + u]! - from[u]!,
      ay = world[o + v]! - from[v]!,
      bx = world[o + slot.bx + u]! - from[u]!,
      by = world[o + slot.bx + v]! - from[v]!,
      cx = world[o + slot.cx + u]! - from[u]!,
      cy = world[o + slot.cx + v]! - from[v]!
    const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (!det) continue
    const s = (-ax * (cy - ay) + ay * (cx - ax)) / det,
      r = (-(bx - ax) * ay + (by - ay) * ax) / det
    if (s < 0 || r < 0 || s + r > 1) continue
    const along =
      (world[o + axis]! +
        s * (world[o + slot.bx + axis]! - world[o + axis]!) +
        r * (world[o + slot.cx + axis]! - world[o + axis]!) -
        from[axis]!) *
      sign
    if (along > 0 && along < nearest) nearest = along
  }
  return nearest
}

const sizeOf = (box: Box) =>
  Math.max(box[slot.upper] - box[0], box[slot.upper + 1]! - box[1], box[slot.upper + 2]! - box[2])
const merge = (a: Box, b: Box) =>
  a.map((value, k) => (k < slot.upper ? Math.min(value, b[k]!) : Math.max(value, b[k]!))) as Box

function studioChecks(scene: Studio, kinds: readonly string[]): readonly StudioProblem[] {
  if (!scene.faces.length) return []
  const world = worldOf(scene)
  const { bodies, owner } = bodiesOf(scene, world)
  const all = bodies.reduce<Box>((box, body) => merge(box, body.box), empty())
  const extent = sizeOf(all)
  const cell = extent / grid.cells
  const links = bodies.map(() => new Set<number>())
  let last = -1
  const grains = voxels(world, owner, all, cell, (a, b) => {
    const pair = a * bodies.length + b
    if (pair === last) return
    last = pair
    links[a]!.add(b)
    links[b]!.add(a)
  })
  const island = new Int32Array(bodies.length).fill(-1)
  let made = 0
  for (let start = 0; start < bodies.length; start++) {
    if (island[start] !== -1) continue
    const queue = [start]
    island[start] = made
    while (queue.length)
      for (const next of links[queue.pop()!]!)
        if (island[next] === -1) {
          island[next] = made
          queue.push(next)
        }
    made++
  }
  const members = Array.from({ length: made }, (): number[] => [])
  for (let at = 0; at < bodies.length; at++) members[island[at]!]!.push(at)
  const boxes = members.map((list) => list.reduce((box, at) => merge(box, bodies[at]!.box), empty()))
  const buckets = new Map<number, Bucket>()
  const share = (mine: number, host: number) => {
    let bucket = buckets.get(host)
    if (!bucket) {
      bucket = bucketOf(world, bodies[host]!)
      buckets.set(host, bucket)
    }
    return insideShare(world, bodies[mine]!, bucket)
  }
  const held = new Set<number>()
  for (let which = 0; which < made; which++) if (boxes[which]![2] <= all[2] + grid.ground * cell) held.add(which)
  for (let changed = true; changed;) {
    changed = false
    for (let which = 0; which < made; which++) {
      if (held.has(which)) continue
      const hold = members.some((list, other) => {
        if (!held.has(other)) return false
        return list.some(
          (host) =>
            within(bodies[host]!.box, boxes[which]!, cell) ||
            within(boxes[which]!, bodies[host]!.box, 0) ||
            members[which]!.some(
              (mine) => within(bodies[host]!.box, bodies[mine]!.box, cell) && share(mine, host) >= grid.held,
            ),
        )
      })
      if (hold) {
        held.add(which)
        changed = true
      }
    }
  }
  const pinned = new Set(scene.pins.map(({ on }) => on))
  const tubeOf = (list: readonly number[]) => {
    const parts = [...new Set(list.map((at) => bodies[at]!.part))]
    const tubes = parts.filter((part) => kinds[part] === "tube")
    if (tubes.length !== 1) return false
    const length = sizeOf(
      list.filter((at) => bodies[at]!.part === tubes[0]).reduce((box, at) => merge(box, bodies[at]!.box), empty()),
    )
    return list.every((at) => bodies[at]!.part === tubes[0] || sizeOf(bodies[at]!.box) <= length * grid.head)
  }
  const floating = members
    .flatMap((list, which) =>
      held.has(which) || sizeOf(boxes[which]!) < extent * grid.marker || tubeOf(list)
        ? []
        : [
            {
              which,
              ...gapOf(grains, island, which, cell, { own: boxes[which]!, all, of: (body) => bodies[body]!.box }),
              names: [...new Set(list.map((at) => scene.names[bodies[at]!.part]!))],
              volume: list.reduce((sum, at) => {
                const box = bodies[at]!.box
                return (
                  sum + (box[slot.upper] - box[0]) * (box[slot.upper + 1]! - box[1]) * (box[slot.upper + 2]! - box[2])
                )
              }, 0),
            },
          ],
    )
    .filter(
      ({ which, near, names, move, gap }) =>
        !seated(which, names, move, gap, scene.ground, pinned, boxes, bodies, held, island, slot.upper) &&
        ((near === undefined ? scene.ground > 0 : across(boxes[which]!, near)) ||
          bodies.some((body, at) => held.has(island[at]!) && across(boxes[which]!, body.box))),
    )
    .toSorted((a, b) => b.volume - a.volume)
  const merged = new Map<string, (typeof floating)[number] & { count: number }>()
  for (const each of floating) {
    const key = each.names.join("\n")
    const seen = merged.get(key)
    if (seen) seen.count++
    else merged.set(key, { ...each, count: 1 })
  }
  const found: StudioProblem[] = []
  for (const { names, count, gap, move } of [...merged.values()].slice(0, grid.listed)) {
    const one = names.length === 1
    const copies = count > 1 ? ` (${String(count)} copies)` : ""
    found.push({
      code: "figure-floating",
      says: `${named(names)}${copies} ${one ? "touches" : "touch"} no other part and not the ground, so ${one ? "it floats" : "they float"} ${String(round(gap))} from the nearest part. Move ${one ? "it" : "them"} by [${move.join(", ")}] to close the gap, or add the part that holds ${one ? "it" : "them"}.`,
    })
  }
  const buried = new Map<number, { host: number; inside: number }>()
  for (const [mine, body] of bodies.entries()) {
    if (!pinned.has(scene.names[body.part]!) && sizeOf(body.box) < extent * grid.large) continue
    for (const [host, other] of bodies.entries()) {
      if (other.part === body.part || (scene.surfaces[other.part]?.transmission ?? 0) > grid.opaque) continue
      if (!within(other.box, body.box, cell)) continue
      const inside = share(mine, host)
      if (inside >= grid.buried && (buried.get(body.part)?.inside ?? 0) < inside)
        buried.set(body.part, { host, inside })
    }
  }
  for (const [part, { host, inside }] of [...buried.entries()].slice(0, grid.listed)) {
    const name = scene.names[part]!,
      around = scene.names[bodies[host]!.part]!
    const own = bodies.find((body) => body.part === part)!.box
    const axis = [0, 1, 2].reduce((best, each) =>
      own[each + slot.upper]! - own[each]! > own[best + slot.upper]! - own[best]! ? each : best,
    )
    const centre = [0, 1, 2].map((each) => (own[each]! + own[each + slot.upper]!) / 2) as [number, number, number]
    const out = (["+", "-"] as const)
      .map((sign) => ({ sign, by: wall(world, bodies[host]!, centre, axis, sign === "+" ? 1 : -1) }))
      .toSorted((a, b) => a.by - b.by)[0]!
    found.push({
      code: "figure-buried",
      says: `${quote(name)} sits ${String(Math.round(inside * grid.percent))}% inside ${quote(around)}, an opaque part, so the reader cannot see it. Move ${quote(name)} along ${out.sign}${"xyz"[axis]!} by ${String(round(out.by))} so half of it stands out, or give ${quote(around)} a glass material.`,
    })
  }
  return found
}

export function studioRead(shown: Studio, assembled: Studio, kinds: readonly string[]) {
  return { geometry: studioChecks(assembled, kinds), view: studioView(shown) }
}
