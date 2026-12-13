import earcut from "earcut"

import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { type Emit, type Vertex, add, cross, dot3, scale, sub, unit } from "./mesh-math.js"

export type Face = { readonly loop: readonly Vertex[]; readonly n: Point; readonly w: number }

const flatFacts = counts({ level: 1e-6, weld: 1e-4, area: 1e-6, edgeSpan: 67_108_864 })

const keyOf = (p: Point) => p.map((value) => String(Math.round(value / flatFacts.weld))).join(",")

const edgeSpan = flatFacts.edgeSpan

export function numbering() {
  const ids = new Map<string, number>()
  return (p: Point) => {
    const key = keyOf(p)
    const known = ids.get(key)
    if (known !== undefined) return known
    ids.set(key, ids.size)
    return ids.size - 1
  }
}

export const edgeOf = (from: number, to: number) => from * edgeSpan + to

function basis(n: Point) {
  const helper: Point = Math.abs(n[0]) < figureFacts.half ? [1, 0, 0] : [0, 1, 0]
  const u = unit(cross(helper, n))
  return { u, v: cross(n, u) }
}

function areaOf(loop: readonly (readonly [number, number])[]) {
  let sum = 0
  loop.forEach(([x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length]!
    sum += x * ny - nx * y
  })
  return sum / 2
}

function inside([x, y]: readonly [number, number], loop: readonly (readonly [number, number])[]) {
  let hit = false
  loop.forEach(([ax, ay], at) => {
    const [bx, by] = loop[(at + 1) % loop.length]!
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
  })
  return hit
}

function fan(loop: readonly Vertex[], emit: Emit) {
  if (loop.length < figureFacts.triple) return
  const size = loop.length
  const facing = loop.reduce((sum, { n }) => add(sum, n), [0, 0, 0] as Point)
  for (let start = 0; start < size; start++) {
    const at = (step: number) => loop[(start + step) % size]!
    let fine = true
    for (let step = 1; step + 1 < size && fine; step++)
      fine =
        dot3(cross(sub(at(step).p, at(0).p), sub(at(step + 1).p, at(0).p)), facing) > flatFacts.area * flatFacts.area
    if (!fine) continue
    for (let step = 1; step + 1 < size; step++) emit(at(0), at(step), at(step + 1))
    return
  }
  const centre: Vertex = {
    p: scale(
      loop.reduce((sum, { p }) => add(sum, p), [0, 0, 0] as Point),
      1 / size,
    ),
    n: unit(facing),
  }
  loop.forEach((vertex, at) => emit(centre, vertex, loop[(at + 1) % size]!))
}

function chained(group: readonly Face[], idOf: (p: Point) => number): Vertex[][] | undefined {
  const points = new Map<number, Vertex>()
  const out = new Map<number, number[]>()
  const twins = new Map<number, number>()
  let clash = false
  for (const { loop } of group) {
    const ids = loop.map(({ p }) => idOf(p))
    loop.forEach((vertex, at) => {
      const from = ids[at]!
      const to = ids[(at + 1) % loop.length]!
      const seen = points.get(from)
      if (seen && dot3(seen.n, vertex.n) < 1 - flatFacts.level) clash = true
      points.set(from, seen ?? vertex)
      const back = edgeOf(to, from)
      const waiting = twins.get(back) ?? 0
      if (waiting > 0) twins.set(back, waiting - 1)
      else twins.set(edgeOf(from, to), (twins.get(edgeOf(from, to)) ?? 0) + 1)
    })
  }
  for (const [edge, count] of twins)
    for (let at = 0; at < count; at++) {
      const from = Math.floor(edge / edgeSpan)
      const list = out.get(from) ?? []
      list.push(edge - from * edgeSpan)
      out.set(from, list)
    }
  if (clash) return undefined
  const loops: Vertex[][] = []
  for (const start of out.keys())
    while (out.get(start)!.length) {
      const loop: Vertex[] = []
      let at = start
      do {
        const next = out.get(at)?.pop()
        if (next === undefined || loop.length > points.size) return undefined
        loop.push(points.get(at)!)
        at = next
      } while (at !== start)
      loops.push(loop)
    }
  return loops
}

type Run = { vertex: Vertex; after: Vertex[] }

function straight(loop: readonly Vertex[], n: Point): Run[] {
  const kept: Run[] = loop.map((vertex) => ({ vertex, after: [] }))
  let at = 0
  let still = 0
  while (kept.length > figureFacts.triple && still < kept.length) {
    const before = kept[(at + kept.length - 1) % kept.length]!
    const here = kept[at % kept.length]!
    const after = kept[(at + 1) % kept.length]!
    const into = sub(here.vertex.p, before.vertex.p)
    const out = sub(after.vertex.p, here.vertex.p)
    const bend = dot3(cross(into, out), n)
    if (Math.abs(bend) <= flatFacts.weld * Math.sqrt(dot3(into, into) + dot3(out, out)) && dot3(into, out) > 0) {
      before.after.push(here.vertex, ...here.after)
      kept.splice(at % kept.length, 1)
      still = 0
    } else {
      at = (at % kept.length) + 1
      still++
    }
  }
  return kept
}

function flatGroup(group: readonly Face[], emit: Emit, idOf: (p: Point) => number): boolean {
  const linked = chained(group, idOf)
  if (!linked) return false
  const { n } = group[0]!
  const runs = linked.map((loop) => straight(loop, n))
  const loops = runs.map((run) => run.map(({ vertex }) => vertex))
  const gaps = new Map<number, Vertex[]>()
  for (const run of runs)
    run.forEach(({ vertex, after }, at) => {
      if (after.length) gaps.set(edgeOf(idOf(vertex.p), idOf(run[(at + 1) % run.length]!.vertex.p)), after)
    })
  const { u, v } = basis(n)
  const flat = loops.map((loop) => loop.map(({ p }): [number, number] => [dot3(p, u), dot3(p, v)]))
  const areas = flat.map(areaOf)
  const given = group.reduce(
    (sum, { loop }) => sum + areaOf(loop.map(({ p }): [number, number] => [dot3(p, u), dot3(p, v)])),
    0,
  )
  const outers = areas.flatMap((area, at) => (area > 0 ? [at] : []))
  const holes = new Map<number, number[]>(outers.map((at) => [at, []]))
  for (const [at, area] of areas.entries()) {
    if (area > 0) continue
    const owner = outers.filter((outer) => inside(flat[at]![0]!, flat[outer]!)).sort((a, b) => areas[a]! - areas[b]!)[0]
    if (owner === undefined) return false
    holes.get(owner)!.push(at)
  }
  const made: [Vertex, Vertex, Vertex][] = []
  let total = 0
  for (const outer of outers) {
    const parts = [outer, ...holes.get(outer)!]
    const corners = parts.flatMap((at) => loops[at]!)
    const coords = parts.flatMap((at) => flat[at]!.flat())
    const starts: number[] = []
    let count = loops[outer]!.length
    for (const hole of holes.get(outer)!) {
      starts.push(count)
      count += loops[hole]!.length
    }
    const triangles = earcut(coords, starts)
    const placed: [Vertex, Vertex, Vertex][] = []
    for (let at = 0; at < triangles.length; at += figureFacts.triple) {
      const [a, b, c] = [corners[triangles[at]!]!, corners[triangles[at + 1]!]!, corners[triangles[at + 2]!]!]
      const facing = dot3(cross(sub(b.p, a.p), sub(c.p, a.p)), n)
      if (Math.abs(facing) <= flatFacts.area * flatFacts.area) return false
      total += Math.abs(facing) / 2
      placed.push(facing < 0 ? [a, c, b] : [a, b, c])
    }
    if (new Set(triangles).size !== corners.length) return false
    made.push(...placed)
  }
  if (Math.abs(total - given) > flatFacts.area * Math.max(1, Math.abs(given))) return false
  for (const triangle of made) {
    if (!gaps.size) {
      emit(triangle[0], triangle[1], triangle[2])
      continue
    }
    const rim = triangle.flatMap((corner, side) => [
      corner,
      ...(gaps.get(edgeOf(idOf(corner.p), idOf(triangle[(side + 1) % figureFacts.triple]!.p))) ?? []),
    ])
    if (rim.length === figureFacts.triple) emit(triangle[0], triangle[1], triangle[2])
    else fan(rim, emit)
  }
  return true
}

export function faces(all: readonly Face[], emit: Emit) {
  const idOf = numbering()
  const groups = new Map<string, Face[]>()
  for (const face of all) {
    const key = [
      ...face.n.map((value) => Math.round(value / flatFacts.level)),
      Math.round(face.w / flatFacts.weld),
    ].join(",")
    const group = groups.get(key) ?? []
    group.push(face)
    groups.set(key, group)
  }
  for (const group of groups.values())
    if (group.length === 1 || !flatGroup(group, emit, idOf)) for (const { loop } of group) fan(loop, emit)
}
