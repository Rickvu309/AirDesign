import earcut from "earcut"

import { BlockPropertyError, counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import {
  type Emit,
  type Pair,
  type Vertex,
  cross,
  edgeNormals,
  face,
  meshFacts,
  quad,
  refuse,
  side,
  smoothed,
  solidLoops,
  sub,
  unit,
} from "./mesh-math.js"

const edgeFacts = counts({ search: 14, hundredths: 100 })

type Ring = { z: number; inset: number; out: number; up: number }

function flat(emit: Emit): Emit {
  return (a, b, c) => {
    const n = cross(sub(b.p, a.p), sub(c.p, a.p))
    if (Math.hypot(...n) < figureFacts.level) return
    const facing = unit(n)
    emit({ p: a.p, n: facing }, { p: b.p, n: facing }, { p: c.p, n: facing })
  }
}

export function chamferedBox(halves: readonly number[], cut: number, emit: Emit) {
  const draw = flat(emit)
  const at = (axis: number, u: number, v: number, values: readonly [number, number, number]): Point => {
    const p = [0, 0, 0]
    p[axis] = values[0]
    p[u] = values[1]
    p[v] = values[2]
    return [p[0]!, p[1]!, p[2]!]
  }
  const vertex = (p: Point, toward: Point): Vertex => ({ p, n: unit(toward) })
  for (let axis = 0; axis < figureFacts.triple; axis++) {
    const u = (axis + 1) % figureFacts.triple
    const v = (axis + 2) % figureFacts.triple
    const [ha, hu, hv] = [halves[axis]!, halves[u]!, halves[v]!]
    for (const s of [-1, 1]) {
      const toward = at(axis, u, v, [s, 0, 0])
      quad(
        draw,
        vertex(at(axis, u, v, [s * ha, -(hu - cut), -(hv - cut)]), toward),
        vertex(at(axis, u, v, [s * ha, hu - cut, -(hv - cut)]), toward),
        vertex(at(axis, u, v, [s * ha, hu - cut, hv - cut]), toward),
        vertex(at(axis, u, v, [s * ha, -(hu - cut), hv - cut]), toward),
      )
    }
    for (const su of [-1, 1])
      for (const sv of [-1, 1]) {
        const toward = at(axis, u, v, [0, su, sv])
        quad(
          draw,
          vertex(at(axis, u, v, [-(ha - cut), su * hu, sv * (hv - cut)]), toward),
          vertex(at(axis, u, v, [ha - cut, su * hu, sv * (hv - cut)]), toward),
          vertex(at(axis, u, v, [ha - cut, su * (hu - cut), sv * hv]), toward),
          vertex(at(axis, u, v, [-(ha - cut), su * (hu - cut), sv * hv]), toward),
        )
      }
  }
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        const toward: Point = [sx, sy, sz]
        const [hx, hy, hz] = halves as [number, number, number]
        face(
          draw,
          vertex([sx * hx, sy * (hy - cut), sz * (hz - cut)], toward),
          vertex([sx * (hx - cut), sy * hy, sz * (hz - cut)], toward),
          vertex([sx * (hx - cut), sy * (hy - cut), sz * hz], toward),
        )
      }
}

function inward(loop: readonly Pair[]): readonly Pair[] {
  const normals = edgeNormals(loop)
  return loop.map((_, at) => {
    const [ax, ay] = normals[(at + loop.length - 1) % loop.length]!
    const [bx, by] = normals[at]!
    const meet = 1 + ax * bx + ay * by
    return [-(ax + bx) / meet, -(ay + by) / meet]
  })
}

const moved = (loop: readonly Pair[], miter: readonly Pair[], by: number): readonly Pair[] =>
  loop.map(([x, y], at) => [x + miter[at]![0] * by, y + miter[at]![1] * by])

function holds(loops: readonly (readonly Pair[])[], miters: readonly (readonly Pair[])[], by: number) {
  const shrunk = loops.map((loop, at) => moved(loop, miters[at]!, by))
  for (const [index, loop] of shrunk.entries()) {
    const before = loops[index]!
    for (let at = 0; at < loop.length; at++) {
      const next = (at + 1) % loop.length
      const along =
        (loop[next]![0] - loop[at]![0]) * (before[next]![0] - before[at]![0]) +
        (loop[next]![1] - loop[at]![1]) * (before[next]![1] - before[at]![1])
      if (along <= 0) return false
    }
  }
  try {
    solidLoops(
      shrunk[0]!,
      shrunk.slice(1).map((loop) => [...loop].reverse()),
    )
  } catch (error) {
    if (error instanceof BlockPropertyError) return false
    throw error
  }
  return true
}

function ringsOf(top: number, radius: number, rounded: boolean, arcSteps: number): readonly (readonly [Ring, Ring])[] {
  const steps = rounded ? arcSteps : 1
  const arc = (sign: number): Ring[] =>
    Array.from({ length: steps + 1 }, (_, at) => {
      const turn = ((at / steps) * Math.PI) / 2
      return rounded
        ? {
            z: sign * (top - radius + radius * Math.cos(turn)),
            inset: radius - radius * Math.sin(turn),
            out: Math.sin(turn),
            up: sign * Math.cos(turn),
          }
        : {
            z: sign * (top - radius * at),
            inset: radius * (1 - at),
            out: Math.SQRT1_2,
            up: sign * Math.SQRT1_2,
          }
    })
  const low = arc(-1)
  const high = arc(1).reverse()
  const bands: (readonly [Ring, Ring])[] = []
  for (let at = 0; at + 1 < low.length; at++) bands.push([low[at]!, low[at + 1]!])
  const wall = (ring: Ring): Ring => ({ ...ring, out: 1, up: 0 })
  if (top - radius > figureFacts.level) bands.push([wall(low[low.length - 1]!), wall(high[0]!)])
  for (let at = 0; at + 1 < high.length; at++) bands.push([high[at]!, high[at + 1]!])
  return bands
}

export function bevelRoom(outline: readonly Pair[], holes: readonly (readonly Pair[])[], height: number): number {
  const top = height / 2
  const loops = solidLoops(outline, holes)
  const miters = loops.map(inward)
  if (holds(loops, miters, top)) return top
  let low = 0
  let high = top
  for (let step = 0; step < edgeFacts.search; step += 1) {
    const mid = (low + high) / 2
    if (holds(loops, miters, mid)) low = mid
    else high = mid
  }
  return low
}

export function edgedExtrude(
  outline: readonly Pair[],
  holes: readonly (readonly Pair[])[],
  height: number,
  radius: number,
  rounded: boolean,
  emit: Emit,
  arcSteps: number = meshFacts.bevelSteps,
) {
  const word = rounded ? "bevel" : "chamfer"
  const top = height / 2
  if (radius > top) refuse(`an extrude's ${word} can be at most half its height, here ${String(top)}`)
  const loops = solidLoops(outline, holes)
  const miters = loops.map(inward)
  if (!holds(loops, miters, radius)) {
    let low = 0
    let high = radius
    for (let step = 0; step < edgeFacts.search; step++) {
      const mid = (low + high) / 2
      if (holds(loops, miters, mid)) low = mid
      else high = mid
    }
    const most = Math.floor(low * edgeFacts.hundredths) / edgeFacts.hundredths
    refuse(
      `an extrude's ${word} of ${String(radius)} closes its thinnest wall: use a ${word} of at most ${String(most)}, or widen the wall`,
    )
  }
  for (const [index, loop] of loops.entries()) {
    const miter = miters[index]!
    const normals = edgeNormals(loop)
    const count = loop.length
    const place = (at: number, ring: Ring, n: Pair): Vertex => ({
      p: [loop[at]![0] + miter[at]![0] * ring.inset, loop[at]![1] + miter[at]![1] * ring.inset, ring.z],
      n: unit([n[0] * ring.out, n[1] * ring.out, ring.up]),
    })
    for (const [low, high] of ringsOf(top, radius, rounded, arcSteps))
      for (let at = 0; at < count; at++) {
        const next = (at + 1) % count
        const start = smoothed(normals, at, (at + count - 1) % count)
        const end = smoothed(normals, at, next)
        quad(emit, place(at, low, start), place(next, low, end), place(next, high, end), place(at, high, start))
      }
  }
  const capLoops = loops.map((loop, at) => moved(loop, miters[at]!, radius))
  const points = capLoops.flat()
  const starts = capLoops
    .slice(0, -1)
    .map((_, at) => capLoops.slice(0, at + 1).reduce((sum, loop) => sum + loop.length, 0))
  const caps = earcut(points.flat(), starts)
  for (const [z, nz] of [
    [top, 1],
    [-top, -1],
  ] as const) {
    const n: Point = [0, 0, nz]
    const at = (index: number): Vertex => ({ p: [points[index]![0], points[index]![1], z], n })
    for (let k = 0; k < caps.length; k += figureFacts.triple) {
      const [a, b, c] = [caps[k]!, caps[k + 1]!, caps[k + 2]!]
      if (side(points[a]!, points[b]!, points[c]!) !== 0) face(emit, at(a), at(b), at(c))
    }
  }
}
