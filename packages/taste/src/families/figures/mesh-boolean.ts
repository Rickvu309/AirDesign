import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { faces } from "./mesh-boolean-faces.js"
import { between, welded } from "./mesh-boolean-weld.js"
import { type Emit, type Vertex, add, cross, dot3, length, radiansPer, refuse, scale, sub, unit } from "./mesh-math.js"

type Shape = Readonly<Record<string, unknown>>
type Polygon = { readonly v: readonly Vertex[]; readonly n: Point; readonly w: number; readonly from?: Polygon }
type Node = { n?: Point; w: number; front?: Node | undefined; back?: Node | undefined; held: Polygon[] }
type Bounds = readonly [Point, Point]

const booleanFacts = counts({
  fewestShapes: 2,
  mostShapes: 64,
  deepest: 4,
  mostTriangles: 60_000,
  work: 6_000_000,
  candidates: 9,
  splitCost: 6,
  tolerance: 1e-5,
  coplanar: 0,
  front: 1,
  back: 2,
  spanning: 3,
  leastScale: 0.0001,
  mostScale: 1000,
})

const ops = ["subtract", "union", "intersect"] as const
type Op = (typeof ops)[number]
const own = ["at", "rotate", "scale"]

export const isBoolean = (shape: unknown): shape is Shape =>
  typeof shape === "object" && shape !== null && !Array.isArray(shape) && (shape as Shape).kind === "boolean"

let work = 0
const tolerance = booleanFacts.tolerance

function spend(units: number) {
  work += units
  if (work > booleanFacts.work)
    refuse("this boolean takes too much work: give its shapes fewer segments or use fewer cutters")
}

function triple(raw: unknown, field: string, least: number, most: number): Point {
  if (
    !Array.isArray(raw) ||
    raw.length !== figureFacts.triple ||
    !raw.every(
      (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= least && value <= most,
    )
  )
    refuse(`give a boolean shape's ${field} as [x, y, z], each from ${String(least)} to ${String(most)}`)
  return [raw[0] as number, raw[1] as number, raw[2] as number]
}

function rotation([rx, ry, rz]: Point) {
  const sx = Math.sin(radiansPer * rx),
    cx = Math.cos(radiansPer * rx),
    sy = Math.sin(radiansPer * ry),
    cy = Math.cos(radiansPer * ry),
    sz = Math.sin(radiansPer * rz),
    cz = Math.cos(radiansPer * rz)
  return ([x, y, z]: Point): Point => {
    const v = y * cx - z * sx,
      w = y * sx + z * cx,
      u = x * cy + w * sy
    return [u * cz - v * sz, u * sz + v * cz, w * cy - x * sy]
  }
}

function polygonOf(v: readonly Vertex[]): Polygon | undefined {
  let facing: Point = [0, 0, 0]
  v.forEach(({ p }, at) => {
    facing = add(facing, cross(p, v[(at + 1) % v.length]!.p))
  })
  const size = length(facing)
  if (size <= tolerance * tolerance) return undefined
  const n = scale(facing, 1 / size)
  return { v, n, w: dot3(n, v[0]!.p) }
}

const flip = (polygon: Polygon): Polygon => ({
  v: [...polygon.v].reverse().map(({ p, n }) => ({ p, n: scale(n, -1) })),
  n: scale(polygon.n, -1),
  w: -polygon.w,
  ...(polygon.from ? { from: polygon.from } : {}),
})

function areaOf({ v, n }: Polygon) {
  let facing: Point = [0, 0, 0]
  v.forEach(({ p }, at) => {
    facing = add(facing, cross(p, v[(at + 1) % v.length]!.p))
  })
  return Math.abs(dot3(facing, n)) / 2
}

function rejoined(polygons: readonly Polygon[]): Polygon[] {
  const pieces = new Map<Polygon, Polygon[]>()
  for (const polygon of polygons) {
    const from = polygon.from!
    const list = pieces.get(from) ?? []
    list.push(polygon)
    pieces.set(from, list)
  }
  spend(polygons.length)
  return [...pieces].flatMap(([from, list]) => {
    if (list.length === 1 && list[0]!.v.length === from.v.length) return list
    const whole = areaOf(from)
    const kept = list.reduce((sum, piece) => sum + areaOf(piece), 0)
    if (Math.abs(whole - kept) > tolerance * Math.max(1, whole)) return list
    const { from: _, ...plain } = from
    return [dot3(list[0]!.n, from.n) > 0 ? plain : flip(plain)]
  })
}

function split(
  n: Point,
  w: number,
  polygon: Polygon,
  sameFront: Polygon[],
  sameBack: Polygon[],
  front: Polygon[],
  back: Polygon[],
) {
  spend(polygon.v.length)
  let kind = 0
  const kinds = polygon.v.map(({ p }) => {
    const t = dot3(n, p) - w
    const each = t < -tolerance ? booleanFacts.back : t > tolerance ? booleanFacts.front : booleanFacts.coplanar
    kind |= each
    return each
  })
  if (kind === booleanFacts.coplanar) (dot3(n, polygon.n) > 0 ? sameFront : sameBack).push(polygon)
  else if (kind === booleanFacts.front) front.push(polygon)
  else if (kind === booleanFacts.back) back.push(polygon)
  else {
    const ahead: Vertex[] = []
    const behind: Vertex[] = []
    polygon.v.forEach((vertex, at) => {
      const next = polygon.v[(at + 1) % polygon.v.length]!
      const here = kinds[at]!
      const there = kinds[(at + 1) % polygon.v.length]!
      if (here !== booleanFacts.back) ahead.push(vertex)
      if (here !== booleanFacts.front) behind.push(vertex)
      if ((here | there) === booleanFacts.spanning) {
        const cut = between(vertex, next, (w - dot3(n, vertex.p)) / dot3(n, sub(next.p, vertex.p)))
        ahead.push(cut)
        behind.push(cut)
      }
    })
    if (ahead.length >= figureFacts.triple) front.push({ ...polygon, v: ahead })
    if (behind.length >= figureFacts.triple) back.push({ ...polygon, v: behind })
  }
}

function splitter(polygons: readonly Polygon[]): Polygon {
  if (polygons.length <= booleanFacts.candidates) return polygons[0]!
  let best = polygons[0]!
  let score = Number.POSITIVE_INFINITY
  const stride = Math.max(1, Math.floor(polygons.length / booleanFacts.candidates))
  const sample = polygons.filter((_, at) => at % stride === 0).slice(0, booleanFacts.candidates)
  for (const candidate of sample) {
    let ahead = 0,
      behind = 0,
      cuts = 0
    for (const other of sample) {
      let kind = 0
      for (const { p } of other.v) {
        const t = dot3(candidate.n, p) - candidate.w
        kind |= t < -tolerance ? booleanFacts.back : t > tolerance ? booleanFacts.front : booleanFacts.coplanar
      }
      if (kind === booleanFacts.spanning) cuts++
      else if (kind === booleanFacts.front) ahead++
      else if (kind === booleanFacts.back) behind++
    }
    const value = cuts * booleanFacts.splitCost + Math.abs(ahead - behind)
    if (value < score) {
      score = value
      best = candidate
    }
  }
  spend(sample.length * sample.length)
  return best
}

function separation(list: readonly Polygon[]): { n: Point; w: number } | undefined {
  let best: { n: Point; w: number } | undefined
  let balance = Number.POSITIVE_INFINITY
  for (let axis = 0; axis < figureFacts.triple; axis++) {
    const spans = list.map(({ v }) => {
      let low = Infinity,
        high = -Infinity
      for (const { p } of v) {
        low = Math.min(low, p[axis]!)
        high = Math.max(high, p[axis]!)
      }
      return [low, high] as const
    })
    spans.sort((x, y) => x[0] - y[0])
    spend(list.length)
    let reach = -Infinity
    for (let at = 0; at + 1 < spans.length; at++) {
      reach = Math.max(reach, spans[at]![1])
      const next = spans[at + 1]![0]
      const lean = Math.abs(spans.length - 2 * (at + 1))
      if (next - reach > 2 * tolerance && lean < balance) {
        balance = lean
        best = { n: [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0], w: (reach + next) / 2 }
      }
    }
  }
  return best
}

type Solid = { readonly root: Node; readonly bounds: Bounds; inverted: boolean }

function tree(polygons: Polygon[]): Solid {
  const root: Node = { w: 0, held: [] }
  const stack: [Node, Polygon[], boolean][] = [[root, polygons, true]]
  while (stack.length) {
    const [node, list, apartBefore] = stack.pop()!
    const parted = apartBefore && list.length > booleanFacts.candidates ? separation(list) : undefined
    const chosen = parted ?? splitter(list)
    node.n = chosen.n
    node.w = chosen.w
    const front: Polygon[] = []
    const back: Polygon[] = []
    for (const polygon of list) split(chosen.n, chosen.w, polygon, node.held, node.held, front, back)
    if (front.length) stack.push([(node.front = { w: 0, held: [] }), front, parted !== undefined])
    if (back.length) stack.push([(node.back = { w: 0, held: [] }), back, parted !== undefined])
  }
  return { root, bounds: boundsOf(polygons), inverted: false }
}

function nodes(root: Node): Node[] {
  const all: Node[] = []
  const stack = [root]
  while (stack.length) {
    const node = stack.pop()!
    all.push(node)
    if (node.front) stack.push(node.front)
    if (node.back) stack.push(node.back)
  }
  return all
}

function invert(solid: Solid) {
  solid.inverted = !solid.inverted
  for (const node of nodes(solid.root)) {
    node.held = node.held.map(flip)
    if (node.n) {
      node.n = scale(node.n, -1)
      node.w = -node.w
    }
    const front = node.front
    node.front = node.back
    node.back = front
  }
}

function clipped(root: Node, polygons: Polygon[]): Polygon[] {
  const kept: Polygon[] = []
  const stack: [Node, Polygon[]][] = [[root, polygons]]
  while (stack.length) {
    const [node, list] = stack.pop()!
    if (!node.n) {
      kept.push(...list)
      continue
    }
    const front: Polygon[] = []
    const back: Polygon[] = []
    for (const polygon of list) split(node.n, node.w, polygon, front, back, front, back)
    if (node.front) stack.push([node.front, front])
    else kept.push(...front)
    if (node.back) stack.push([node.back, back])
  }
  return kept
}

function clipTo(target: Solid, by: Solid) {
  const [low, high] = by.bounds
  for (const node of nodes(target.root)) {
    const near: Polygon[] = []
    const far: Polygon[] = []
    for (const polygon of node.held) {
      const outside = [0, 1, 2].some(
        (axis) =>
          polygon.v.every(({ p }) => p[axis]! < low[axis]! - tolerance) ||
          polygon.v.every(({ p }) => p[axis]! > high[axis]! + tolerance),
      )
      ;(outside ? far : near).push(polygon)
    }
    spend(node.held.length)
    node.held = [...clipped(by.root, near), ...(by.inverted ? [] : far)]
  }
}

const polygonsOf = (solid: Solid) => nodes(solid.root).flatMap((node) => node.held)

function boundsOf(polygons: readonly Polygon[]): Bounds {
  const low: [number, number, number] = [Infinity, Infinity, Infinity]
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (const { v } of polygons)
    for (const { p } of v)
      for (let axis = 0; axis < figureFacts.triple; axis++) {
        low[axis] = Math.min(low[axis]!, p[axis]!)
        high[axis] = Math.max(high[axis]!, p[axis]!)
      }
  return [low, high]
}

const apart = ([al, ah]: Bounds, [bl, bh]: Bounds) =>
  [0, 1, 2].some((axis) => al[axis]! > bh[axis]! + tolerance || bl[axis]! > ah[axis]! + tolerance)

function combine(op: Op, first: Polygon[], second: Polygon[]): Polygon[] {
  if (!first.length || !second.length) return op === "union" ? [...first, ...second] : op === "subtract" ? first : []
  if (apart(boundsOf(first), boundsOf(second)))
    return op === "union" ? [...first, ...second] : op === "subtract" ? first : []
  const a = tree(first.map((polygon) => ({ ...polygon, from: polygon })))
  const b = tree(second.map((polygon) => ({ ...polygon, from: polygon })))
  if (op === "union") {
    clipTo(a, b)
    clipTo(b, a)
    invert(b)
    clipTo(b, a)
    invert(b)
    return rejoined([...polygonsOf(a), ...polygonsOf(b)])
  }
  if (op === "subtract") {
    invert(a)
    clipTo(a, b)
    clipTo(b, a)
    invert(b)
    clipTo(b, a)
    invert(b)
    return rejoined([...polygonsOf(a), ...polygonsOf(b)].map(flip))
  }
  invert(a)
  clipTo(b, a)
  invert(b)
  clipTo(a, b)
  clipTo(b, a)
  return rejoined([...polygonsOf(a), ...polygonsOf(b)].map(flip))
}

function layers(groups: readonly Polygon[][]): Polygon[][] {
  const made: { polygons: Polygon[]; bounds: Bounds[] }[] = []
  for (const polygons of groups) {
    if (!polygons.length) continue
    const bounds = boundsOf(polygons)
    const layer = made.find((each) => each.bounds.every((other) => apart(other, bounds)))
    if (layer) {
      layer.polygons.push(...polygons)
      layer.bounds.push(bounds)
    } else made.push({ polygons: [...polygons], bounds: [bounds] })
  }
  return made.map((layer) => layer.polygons)
}

function together(op: Op, groups: Polygon[][]): Polygon[] {
  if (op === "intersect") return groups.slice(1).reduce((sum, next) => combine(op, sum, next), groups[0]!)
  if (op === "subtract") return layers(groups.slice(1)).reduce((sum, next) => combine(op, sum, next), groups[0]!)
  const piles: { polygons: Polygon[]; bounds: Bounds }[] = []
  for (const polygons of groups) {
    if (!polygons.length) continue
    let bounds = boundsOf(polygons)
    let merged = polygons
    for (let at = piles.length - 1; at >= 0; at--) {
      const pile = piles[at]!
      if (apart(pile.bounds, bounds)) continue
      merged = combine("union", pile.polygons, merged)
      bounds = boundsOf(merged)
      piles.splice(at, 1)
    }
    piles.push({ polygons: merged, bounds })
  }
  return piles.flatMap((pile) => pile.polygons)
}

function placed(raw: Shape): (vertex: Vertex) => Vertex {
  const at = raw.at === undefined ? ([0, 0, 0] as Point) : triple(raw.at, "at", -figureFacts.reach, figureFacts.reach)
  const turn =
    raw.rotate === undefined ? undefined : rotation(triple(raw.rotate, "rotate", -figureFacts.reach, figureFacts.reach))
  const size =
    raw.scale === undefined ? undefined : triple(raw.scale, "scale", booleanFacts.leastScale, booleanFacts.mostScale)
  return ({ p, n }) => {
    let point = size ? ([p[0] * size[0], p[1] * size[1], p[2] * size[2]] as Point) : p
    let normal = size ? unit([n[0] / size[0], n[1] / size[1], n[2] / size[2]]) : n
    if (turn) {
      point = turn(point)
      normal = turn(normal)
    }
    return { p: add(point, at), n: normal }
  }
}

type Draw = (shape: unknown, emit: Emit) => void

function solid(raw: unknown, draw: Draw, depth: number, total: { triangles: number }): Polygon[] {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    refuse("give each boolean shape as an object with a kind")
  const shape = raw as Shape
  const bare = Object.fromEntries(Object.entries(shape).filter(([field]) => !own.includes(field)))
  const move = placed(shape)
  if (isBoolean(bare)) return combined(bare, draw, depth + 1, total).map((polygon) => moved(polygon, move))
  const polygons: Polygon[] = []
  draw(bare, (a, b, c) => {
    total.triangles += 1
    if (total.triangles > booleanFacts.mostTriangles)
      refuse(
        `a boolean's shapes hold up to ${booleanFacts.mostTriangles.toLocaleString("en-US")} triangles: give them fewer segments`,
      )
    const polygon = polygonOf([move(a), move(b), move(c)])
    if (!polygon) return
    const last = polygons.at(-1)
    const joined = last && joinedOf(last, polygon)
    if (joined) polygons[polygons.length - 1] = joined
    else polygons.push(polygon)
  })
  return polygons
}

function joinedOf(last: Polygon, next: Polygon): Polygon | undefined {
  if (dot3(last.n, next.n) < 1 - tolerance || Math.abs(last.w - next.w) > tolerance) return undefined
  const same = (x: Vertex, y: Vertex) => length(sub(x.p, y.p)) <= tolerance && dot3(x.n, y.n) >= 1 - tolerance
  for (let at = 0; at < last.v.length; at++) {
    const from = last.v[at]!
    const to = last.v[(at + 1) % last.v.length]!
    for (let side = 0; side < figureFacts.triple; side++) {
      if (!same(next.v[side]!, to) || !same(next.v[(side + 1) % figureFacts.triple]!, from)) continue
      const v = [...last.v.slice(0, at + 1), next.v[(side + 2) % figureFacts.triple]!, ...last.v.slice(at + 1)]
      const convex = v.every((here, index) => {
        const before = v[(index + v.length - 1) % v.length]!
        const after = v[(index + 1) % v.length]!
        return dot3(cross(sub(here.p, before.p), sub(after.p, here.p)), last.n) > tolerance * tolerance
      })
      return convex ? { ...last, v } : undefined
    }
  }
  return undefined
}

function moved(polygon: Polygon, move: (vertex: Vertex) => Vertex): Polygon {
  return polygonOf(polygon.v.map(move)) ?? polygon
}

function combined(raw: Shape, draw: Draw, depth: number, total: { triangles: number }): Polygon[] {
  if (depth > booleanFacts.deepest) refuse(`nest booleans at most ${String(booleanFacts.deepest)} deep`)
  const stray = Object.keys(raw).find((field) => !["kind", "op", "shapes"].includes(field))
  if (stray !== undefined) refuse(`a boolean takes op and shapes, not ${stray}`)
  const op = ops.find((each) => each === raw.op)
  if (!op) refuse("a boolean's op is subtract, union or intersect")
  const shapes = raw.shapes
  if (!Array.isArray(shapes) || shapes.length < booleanFacts.fewestShapes || shapes.length > booleanFacts.mostShapes)
    refuse(
      `a boolean needs shapes as a list of ${String(booleanFacts.fewestShapes)} to ${String(booleanFacts.mostShapes)} entries`,
    )
  return together(
    op,
    shapes.map((shape: unknown) => solid(shape, draw, depth, total)),
  )
}

export function boolean(raw: Shape, emit: Emit, draw: Draw): void {
  work = 0
  const polygons = combined(raw, draw, 1, { triangles: 0 })
  if (!polygons.length)
    refuse("this boolean leaves nothing: use a smaller cutter, move it to overlap less, or check the op")
  faces(
    welded(polygons, spend).map((loop, at) => ({ loop, n: polygons[at]!.n, w: polygons[at]!.w })),
    emit,
  )
}
