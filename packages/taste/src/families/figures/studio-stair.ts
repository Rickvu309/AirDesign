import { counts, quote } from "../../tree/index.js"
import design from "./furniture.json" with { type: "json" }
import type { Studio } from "./studio-scene.js"

const look = counts({ flat: 0.9, nine: 9, axes: 3, far: 2 })

type Flat = { readonly part: number; readonly copy: number; readonly z: number; readonly at: number }
type Said = { readonly code: "figure-floating"; readonly says: string }

const round = (value: number) => Math.round(value)

function flats(world: Float64Array, copyOf: (triangle: number) => number, span: number) {
  const found: Flat[] = []
  for (let t = 0, at = 0; at < world.length; t++, at += look.nine) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = world.subarray(at, at + look.nine)
    const ux = bx! - ax!,
      uy = by! - ay!,
      uz = bz! - az!,
      vx = cx! - ax!,
      vy = cy! - ay!,
      vz = cz! - az!
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    const size = Math.hypot(nx, ny, nz)
    if (size > 0 && nz / size > look.flat)
      found.push({ part: copyOf(t) % span, copy: copyOf(t), z: (az! + bz! + cz!) / look.axes, at })
  }
  return found
}

function covers(world: Float64Array, at: number, x: number, y: number) {
  const [ax, ay, , bx, by, , cx, cy] = world.subarray(at, at + look.nine)
  const side = (px: number, py: number, qx: number, qy: number) => (qx - px) * (y - py) - (qy - py) * (x - px)
  const d1 = side(ax!, ay!, bx!, by!),
    d2 = side(bx!, by!, cx!, cy!),
    d3 = side(cx!, cy!, ax!, ay!)
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))
}

function centre(world: Float64Array, list: readonly Flat[]) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { at } of list)
    for (let k = 0; k < look.nine; k += look.axes) {
      x0 = Math.min(x0, world[at + k]!)
      x1 = Math.max(x1, world[at + k]!)
      y0 = Math.min(y0, world[at + k + 1]!)
      y1 = Math.max(y1, world[at + k + 1]!)
    }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, d: y1 - y0 }
}

function stairSays(scene: Studio, world: Float64Array, all: readonly Flat[], copy: number): Said | undefined {
  const own = all.filter((flat) => flat.copy === copy)
  const part = own[0]!.part
  const top = Math.max(...own.map(({ z }) => z))
  const tread = centre(
    world,
    own.filter(({ z }) => z > top - 1),
  )
  const levels = [...new Set(own.map(({ z }) => z).filter((z) => z < top - 1))].toSorted((p, q) => q - p)
  const lower = levels
    .map((z) => ({
      z,
      at: centre(
        world,
        own.filter((flat) => Math.abs(flat.z - z) < 1),
      ),
    }))
    .find(({ at }) => Math.hypot(at.x - tread.x, at.y - tread.y) > Math.min(tread.w, tread.d) / 2)
  if (!lower) return undefined
  const below = lower.at
  const step = Math.hypot(tread.x - below.x, tread.y - below.y)
  const [dx, dy] =
    Math.abs(tread.x - below.x) > Math.abs(tread.y - below.y)
      ? [Math.sign(tread.x - below.x), 0]
      : [0, Math.sign(tread.y - below.y)]
  const edge = (dx ? tread.w : tread.d) / 2
  const ahead = (by: number) => [tread.x + dx * (edge + by), tread.y + dy * (edge + by)] as const
  const [px, py] = ahead(step / 2)
  const [fx, fy] = ahead(step * look.far)
  const rise = top - lower.z
  const others = all.filter((flat) => flat.part !== part)
  const level = others.filter(({ z }) => Math.abs(z - top) <= Math.max(1, rise / 2))
  if (level.some(({ at }) => covers(world, at, px, py))) return undefined
  const name = quote(scene.names[part]!)
  const lead = `${name} climbs to ${String(round(top))} but nothing stands level with its top tread, so it ends in mid-air.`
  const past = others
    .filter(({ z, at }) => z >= top / 2 && covers(world, at, fx, fy))
    .toSorted((a, b) => Math.abs(a.z - top) - Math.abs(b.z - top))[0]
  if (past) {
    const steps = Math.max(1, Math.round(past.z / design.steps.rise))
    return {
      code: "figure-floating",
      says: `${lead} Set its height to ${String(round(past.z))}, the top of ${quote(scene.names[past.part]!)} past its top tread, with ${String(steps)} steps.`,
    }
  }
  const away = level[0]
  if (away)
    return {
      code: "figure-floating",
      says: `${lead} Turn or move it so its top tread meets the edge of ${quote(scene.names[away.part]!)}, whose top is at ${String(round(away.z))}.`,
    }
  return {
    code: "figure-floating",
    says: `${lead} Add the floor it climbs to, with its top at ${String(round(top))} against its top tread, or lower the stair.`,
  }
}

export function stairProblems(
  scene: Studio,
  world: Float64Array,
  kinds: readonly string[],
  copyOf: (triangle: number) => number,
  span: number,
): readonly Said[] {
  if (!kinds.includes("stair")) return []
  const all = flats(world, copyOf, span)
  const copies = new Set(all.flatMap(({ part, copy }) => (kinds[part] === "stair" ? [copy] : [])))
  return [...copies].flatMap((copy) => {
    const found = stairSays(scene, world, all, copy)
    return found ? [found] : []
  })
}
