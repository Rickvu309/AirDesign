import { cubeFacts as f } from "./facts.js"
import type { Cube, Spot, Tone } from "./lay.js"
import { type Flat, type View, projected } from "./view.js"

export type Side = "front" | "top" | "left" | "right"
export type Piece = {
  readonly tone: Tone
  readonly side: Side
  readonly faces: readonly (readonly Flat[])[]
  readonly seams: readonly (readonly [Flat, Flat])[]
}
type Face = {
  readonly tone: Tone
  readonly side: Side
  readonly plane: number
  readonly u: number
  readonly v: number
  readonly ring: readonly Flat[]
}
type Group = { readonly tone: Tone; readonly side: Side; readonly faces: Face[] }

const at = ([x, y, z]: Spot) => `${String(x)},${String(y)},${String(z)}`

function spotOn(side: Side, plane: number, u: number, v: number): Spot {
  if (side === "front") return [u, v, plane]
  if (side === "top") return [u, plane, v]
  return [plane, v, u]
}

const quad = (view: View, side: Side, plane: number, [u0, v0, u1, v1]: readonly [number, number, number, number]) =>
  [
    spotOn(side, plane, u0, v0),
    spotOn(side, plane, u1, v0),
    spotOn(side, plane, u1, v1),
    spotOn(side, plane, u0, v1),
  ].map((spot) => projected(view, spot))

function facesOf(cubes: readonly Cube[], view: View): readonly Face[] {
  const filled = new Set(cubes.map((cube) => at(cube.at)))
  const [ex, ey, ez] = view.eye
  const reach = ({ at: [x, y, z] }: Cube) =>
    Math.abs(x + 1 / 2 - ex) + Math.abs(y + 1 / 2 - ey) + Math.abs(z + 1 / 2 - ez)
  return cubes
    .toSorted((a, b) => reach(b) - reach(a))
    .flatMap(({ at: [x, y, z], tone }) => {
      const face = (side: Side, plane: number, u: number, v: number, dx: number, dy: number, dz: number) =>
        filled.has(at([x + dx, y + dy, z + dz]))
          ? []
          : [{ tone, side, plane, u, v, ring: quad(view, side, plane, [u, v, u + 1, v + 1]) }]
      return [
        ...(ex < x ? face("left", x, z, y, -1, 0, 0) : []),
        ...(ex > x + 1 ? face("right", x + 1, z, y, 1, 0, 0) : []),
        ...(ez > z + 1 ? face("front", z + 1, x, y, 0, 0, 1) : []),
        ...(ey > y + 1 ? face("top", y + 1, x, z, 0, 1, 0) : []),
      ]
    })
}

function overlap(a: readonly Flat[], b: readonly Flat[], slack: number): boolean {
  for (const ring of [a, b])
    for (let k = 0; k < ring.length; k += 1) {
      const [p, q] = [ring[k]!, ring[(k + 1) % ring.length]!]
      const [nx, ny] = [q[1] - p[1], p[0] - q[0]]
      const long = Math.hypot(nx, ny) || 1
      const along = (points: readonly Flat[]) => points.map(([x, y]) => (x * nx + y * ny) / long)
      const [left, right] = [along(a), along(b)]
      if (Math.max(...left) <= Math.min(...right) + slack || Math.max(...right) <= Math.min(...left) + slack)
        return false
    }
  return true
}

function grouped(faces: readonly Face[], view: View): readonly Group[] {
  const groups: Group[] = []
  const cell = view.scale
  const shelves = new Map<string, { readonly face: Face; readonly group: number }[]>()
  const cellsOf = ({ ring }: Face) => {
    const [xs, ys] = [ring.map(([x]) => x / cell), ring.map(([, y]) => y / cell)]
    const keys: string[] = []
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x += 1)
      for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y += 1) keys.push(`${String(x)},${String(y)}`)
    return keys
  }
  for (const face of faces) {
    const keys = cellsOf(face)
    let least = 0
    for (const key of keys)
      for (const { face: other, group } of shelves.get(key) ?? [])
        if (group >= least && overlap(face.ring, other.ring, cell * f.overlapSlack)) least = group
    const same = ({ tone, side }: Group) => tone === face.tone && side === face.side
    const found = groups.findIndex((group, k) => k >= least && same(group))
    const under = groups[least]
    const at = found >= 0 && (found > least || under === undefined || same(under)) ? found : groups.length
    if (at === groups.length) groups.push({ tone: face.tone, side: face.side, faces: [] })
    groups[at]!.faces.push(face)
    for (const key of keys) shelves.set(key, [...(shelves.get(key) ?? []), { face, group: at }])
  }
  return groups
}

type Span = readonly [number, number, number, number]

const name = (u: number, v: number) => `${String(u)},${String(v)}`
const cellsIn = (held: ReadonlySet<string>) =>
  [...held]
    .map((each) => each.split(",").map(Number) as [number, number])
    .toSorted((a, b) => a[1] - b[1] || a[0] - b[0])

function sheetsOf(held: ReadonlySet<string>): readonly Span[] {
  const open = new Set(held)
  return cellsIn(held).flatMap(([u, v]): readonly Span[] => {
    if (!open.has(name(u, v))) return []
    let [wide, tall] = [1, 1]
    while (open.has(name(u + wide, v))) wide += 1
    const across = Array.from({ length: wide }, (_, k) => u + k)
    while (across.every((x) => open.has(name(x, v + tall)))) tall += 1
    for (const x of across) for (let y = 0; y < tall; y += 1) open.delete(name(x, v + y))
    return [[u, v, u + wide, v + tall]]
  })
}

function seamsOf(held: ReadonlySet<string>): readonly Span[] {
  const upright = (u: number, v: number) => held.has(name(u, v)) && held.has(name(u - 1, v))
  const level = (u: number, v: number) => held.has(name(u, v)) && held.has(name(u, v - 1))
  return cellsIn(held).flatMap(([u, v]): readonly Span[] => {
    const spans: Span[] = []
    if (upright(u, v) && !upright(u, v - 1)) {
      let end = v + 1
      while (upright(u, end)) end += 1
      spans.push([u, v, u, end])
    }
    if (level(u, v) && !level(u - 1, v)) {
      let end = u + 1
      while (level(end, v)) end += 1
      spans.push([u, v, end, v])
    }
    return spans
  })
}

function merged(view: View, { tone, side, faces }: Group): Piece {
  const planes = new Map<number, Set<string>>()
  for (const { plane, u, v } of faces) planes.set(plane, (planes.get(plane) ?? new Set()).add(name(u, v)))
  return {
    tone,
    side,
    faces: [...planes].flatMap(([plane, held]) =>
      sheetsOf(held).map(([u0, v0, u1, v1]) => quad(view, side, plane, [u0, v0, u1, v1])),
    ),
    seams: [...planes].flatMap(([plane, held]) =>
      seamsOf(held).map(
        ([u0, v0, u1, v1]) =>
          [projected(view, spotOn(side, plane, u0, v0)), projected(view, spotOn(side, plane, u1, v1))] as const,
      ),
    ),
  }
}

export const piecesOf = (cubes: readonly Cube[], view: View): readonly Piece[] =>
  grouped(facesOf(cubes, view), view).map((group) => merged(view, group))
