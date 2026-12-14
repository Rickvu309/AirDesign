import { counts, quote } from "../../tree/index.js"
import type { Studio } from "./studio-scene.js"
import { type Body, type Box, insideOf, pointInside } from "./studio-inside.js"

type Found = { readonly code: "figure-poking" | "figure-arrow-buried"; readonly says: string }
type Wall = (world: Float64Array, body: Body, from: readonly number[], axis: number, sign: number) => number
type Shared = {
  readonly scene: Studio
  readonly world: Float64Array
  readonly bodies: readonly Body[]
  readonly cell: number
  readonly extent: number
  readonly solid: (body: number) => boolean
  readonly share: (mine: number, host: number) => number
}

const grid = counts({
  upper: 3,
  nine: 9,
  vertex: 3,
  smallest: 0.03,
  sits: 0.6,
  boxed: 0.5,
  vertices: 240,
  stray: 0.02,
  least: 1.5,
  most: 0.3,
  listed: 3,
  tip: 8,
  tied: 0.9,
  head: 0.75,
  cells: 96,
  skin: 0.02,
  places: 4,
  opaque: 0.1,
  probes: 16,
  decade: 10,
})
const axes = [0, 1, 2] as const
const names = "xyz"

const empty = (): Box => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
const sizeOf = (box: Box) => Math.max(...axes.map((axis) => box[axis + grid.upper]! - box[axis]!))
const volume = (box: Box) =>
  axes.reduce<number>((product, axis) => product * Math.max(0, box[axis + grid.upper]! - box[axis]!), 1)
const shared = (a: Box, b: Box) =>
  volume([
    ...axes.map((axis) => Math.max(a[axis]!, b[axis]!)),
    ...axes.map((axis) => Math.min(a[axis + grid.upper]!, b[axis + grid.upper]!)),
  ] as Box)
const holds = (box: Box, point: readonly number[], slack: number) =>
  axes.every((axis) => point[axis]! >= box[axis]! - slack && point[axis]! <= box[axis + grid.upper]! + slack)
const rounded = (value: number) => Number(value.toPrecision(2))
const upward = (value: number) => {
  const step = grid.decade ** (Math.floor(Math.log10(value)) - 1)
  return Number((Math.ceil(value / step) * step).toPrecision(2))
}
const keyOf = (point: readonly number[]) => point.map((value) => value.toFixed(grid.places)).join()

function pointsOf(world: Float64Array, body: Body) {
  const seen = new Map<string, readonly number[]>()
  for (const t of body.triangles)
    for (let k = 0; k < grid.nine; k += grid.vertex) {
      const point = axes.map((axis) => world[t * grid.nine + k + axis]!)
      seen.set(keyOf(point), point)
    }
  const all = [...seen.values()]
  const step = Math.max(1, Math.floor(all.length / grid.vertices))
  return all.filter((_, at) => at % step === 0)
}

function outward(point: readonly number[], box: Box) {
  return axes
    .map((axis) => {
      const middle = (box[axis]! + box[axis + grid.upper]!) / 2,
        half = (box[axis + grid.upper]! - box[axis]!) / 2 || 1
      return { axis, reach: (point[axis]! - middle) / half }
    })
    .toSorted((a, b) => Math.abs(b.reach) - Math.abs(a.reach))[0]!
}

export function pokeProblems(
  { scene, world, bodies, cell, extent, solid, share }: Shared,
  wall: Wall,
): readonly Found[] {
  const within = pointInside(world, bodies)
  const found = new Map<number, { host: number; axis: number; sign: number; by: number; copies: number }>()
  for (const [mine, body] of bodies.entries()) {
    if (sizeOf(body.box) < extent * grid.smallest) continue
    let host = -1,
      most: number = grid.sits
    for (const [at, other] of bodies.entries()) {
      if (other.part === body.part || volume(other.box) <= volume(body.box)) continue
      if (shared(other.box, body.box) < volume(body.box) * grid.boxed) continue
      const inside = share(mine, at)
      if (inside >= most) {
        most = inside
        host = at
      }
    }
    if (host < 0) continue
    const around = bodies[host]!
    const points = pointsOf(world, body)
    const out = points.filter((point) => !within(host, point))
    if (out.length < points.length * grid.stray) continue
    let worst: { axis: number; sign: number; by: number; point: readonly number[] } | undefined
    const farthest = out
      .map((point) => ({ point, ...outward(point, around.box) }))
      .toSorted((a, b) => Math.abs(b.reach) - Math.abs(a.reach))
      .slice(0, grid.probes)
    for (const { point, axis, reach } of farthest) {
      const sign = Math.sign(reach) || 1
      const by = wall(world, around, point, axis, -sign)
      if (Number.isFinite(by) && (!worst || by > worst.by)) worst = { axis, sign, by, point }
    }
    if (!worst || worst.by < cell * grid.least) continue
    const long = axes.map((axis) => body.box[axis + grid.upper]! - body.box[axis]!)
    if (long[worst.axis]! < Math.max(...long) * grid.tied || worst.by > long[worst.axis]! * grid.most) continue
    const ends = [worst.axis, worst.axis + grid.upper] as const
    if (body.box[ends[0]]! < around.box[ends[0]]! && body.box[ends[1]]! > around.box[ends[1]]!) continue
    const tip = worst.point
    const touches = bodies.some(
      (other, at) => at !== mine && at !== host && other.part !== body.part && holds(other.box, tip, cell),
    )
    if (touches) continue
    const was = found.get(body.part)
    if (was) was.copies++
    else found.set(body.part, { host, axis: worst.axis, sign: worst.sign, by: worst.by, copies: 1 })
  }
  return [...found.entries()].slice(0, grid.listed).map(([part, { host, axis, sign, by, copies }]) => {
    const name = scene.names[part]!,
      around = scene.names[bodies[host]!.part]!
    const many = copies > 1 ? ` (${String(copies)} copies)` : ""
    const move = `Move ${quote(name)} along ${sign > 0 ? "-" : "+"}${names[axis]!} by ${String(upward(by))}, or shorten it by that much, so it ends inside ${quote(around)}`
    return {
      code: "figure-poking" as const,
      says: `${quote(name)}${many} pokes ${String(rounded(by))} out through the surface of ${quote(around)}, the part it sits in. ${move}${solid(host) ? `, and give ${quote(around)} a glass material so the reader still sees it.` : "."}`,
    }
  })
}

type Head = {
  readonly arrow: number
  readonly tip: readonly number[]
  readonly base: readonly number[]
  readonly body: Body
}

function headsOf(world: Float64Array, bodies: readonly Body[], kinds: readonly string[]): readonly Head[] {
  return bodies.flatMap((body, arrow) => {
    if (kinds[body.part] !== "arrow") return []
    const seen = new Map<string, { count: number; point: readonly number[] }>()
    for (const t of body.triangles)
      for (let k = 0; k < grid.nine; k += grid.vertex) {
        const point = axes.map((axis) => world[t * grid.nine + k + axis]!)
        const key = keyOf(point)
        const was = seen.get(key)
        if (was) was.count++
        else seen.set(key, { count: 1, point })
      }
    const most = Math.max(...[...seen.values()].map(({ count }) => count))
    if (most < grid.tip) return []
    return [...seen.entries()].flatMap(([key, { count, point }]) => {
      if (count < most * grid.tied) return []
      const triangles = body.triangles.filter((t) =>
        [0, grid.vertex, grid.vertex * 2].some(
          (k) => keyOf(axes.map((axis) => world[t * grid.nine + k + axis]!)) === key,
        ),
      )
      const box = empty()
      const rim = [0, 0, 0]
      let rims = 0
      for (const t of triangles)
        for (let k = 0; k < grid.nine; k += grid.vertex) {
          const corner = axes.map((axis) => world[t * grid.nine + k + axis]!)
          for (const axis of axes) {
            box[axis] = Math.min(box[axis]!, corner[axis]!)
            box[axis + grid.upper] = Math.max(box[axis + grid.upper]!, corner[axis]!)
          }
          if (keyOf(corner) === key) continue
          for (const axis of axes) rim[axis]! += corner[axis]!
          rims++
        }
      return [
        { arrow, tip: point, base: rim.map((value) => value / (rims || 1)), body: { part: body.part, box, triangles } },
      ]
    })
  })
}

export function arrowHeadProblems(
  scene: Studio,
  world: Float64Array,
  bodies: readonly Body[],
  kinds: readonly string[],
  wall: Wall,
): readonly Found[] {
  const heads = headsOf(world, bodies, kinds)
  if (!heads.length) return []
  const all = bodies.reduce<Box>(
    (box, body) =>
      box.map((value, k) => (k < grid.upper ? Math.min(value, body.box[k]!) : Math.max(value, body.box[k]!))) as Box,
    empty(),
  )
  const every = [...bodies, ...heads.map(({ body }) => body)]
  const inside = insideOf(world, every, (sizeOf(all) / grid.cells) * grid.skin)
  const found = new Map<number, Found>()
  for (const [at, { arrow, tip, base, body }] of heads.entries()) {
    const part = bodies[arrow]!.part
    if (found.has(part)) continue
    const host = bodies.findIndex(
      (other, index) =>
        kinds[other.part] !== "arrow" &&
        (scene.surfaces[other.part]?.transmission ?? 0) <= grid.opaque &&
        !(scene.cut && !scene.cut.whole[other.part]) &&
        axes.every(
          (axis) =>
            body.box[axis]! >= other.box[axis]! && body.box[axis + grid.upper]! <= other.box[axis + grid.upper]!,
        ) &&
        inside(bodies.length + at, index) >= grid.head,
    )
    if (host < 0) continue
    const along = axes.map((axis) => tip[axis]! - base[axis]!)
    const axis = axes.toSorted((a, b) => Math.abs(along[b]!) - Math.abs(along[a]!))[0]!
    const sign = Math.sign(along[axis]!) || 1
    const length = Math.hypot(...along)
    const back = wall(world, bodies[host]!, tip, axis, -sign)
    const ahead = wall(world, bodies[host]!, tip, axis, sign) + length
    const [way, by] = back <= ahead ? [-sign, back] : [sign, ahead]
    if (!Number.isFinite(by)) continue
    const arrowName = scene.names[part]!,
      around = scene.names[bodies[host]!.part]!
    found.set(part, {
      code: "figure-arrow-buried",
      says: `The head of the arrow ${quote(arrowName)} ends inside ${quote(around)}, an opaque part, so the reader cannot see where it points. Move ${quote(arrowName)} along ${way > 0 ? "+" : "-"}${names[axis]!} by ${String(upward(by))} so its head stands clear, or end its points at the surface of ${quote(around)}.`,
    })
  }
  return [...found.values()].slice(0, grid.listed)
}
