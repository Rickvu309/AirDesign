import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { edgeOf, numbering } from "./mesh-boolean-faces.js"
import { type Vertex, add, cross, dot3, length, scale, sub, unit } from "./mesh-math.js"

type Flat = { readonly v: readonly Vertex[]; readonly n: Point }

const weldFacts = counts({ weld: 1e-4, lean: 1e-6 })

export const between = (a: Vertex, b: Vertex, t: number): Vertex => ({
  p: add(a.p, scale(sub(b.p, a.p), t)),
  n: unit(add(scale(a.n, 1 - t), scale(b.n, t))),
})

function lineOf(from: Point, to: Point) {
  let d = unit(sub(to, from))
  const lead = d.find((value) => Math.abs(value) > weldFacts.lean) ?? 1
  if (lead < 0) d = scale(d, -1)
  const foot = sub(from, scale(d, dot3(from, d)))
  const turn = (value: number) => String(Math.round(value / weldFacts.lean))
  const place = (value: number) => String(Math.round(value / weldFacts.weld))
  return { d, key: [...d.map(turn), ...foot.map(place)].join(",") }
}

function thin(loop: readonly Point[], n: Point) {
  if (loop.length < figureFacts.triple) return true
  let area = 0,
    rim = 0
  loop.forEach((p, at) => {
    const next = loop[(at + 1) % loop.length]!
    area += dot3(cross(p, next), n)
    rim += length(sub(next, p))
  })
  return Math.abs(area) < rim * weldFacts.weld * weldFacts.lean
}

export function welded(polygons: readonly Flat[], spend: (units: number) => void): Vertex[][] {
  const idOf = numbering()
  const loops = polygons.map((polygon) => {
    const loop: { key: number; vertex: Vertex }[] = []
    for (const vertex of polygon.v) {
      const key = idOf(vertex.p)
      if (loop.at(-1)?.key !== key) loop.push({ key, vertex })
    }
    while (loop.length > 1 && loop[0]!.key === loop.at(-1)!.key) loop.pop()
    return thin(
      loop.map(({ vertex }) => vertex.p),
      polygon.n,
    )
      ? []
      : loop
  })
  const edges = new Set<number>()
  for (const loop of loops)
    loop.forEach((corner, at) => edges.add(edgeOf(corner.key, loop[(at + 1) % loop.length]!.key)))
  const lines = new Map<string, { t: number; p: Point }[]>()
  const opened = loops.map((loop) =>
    loop.map((corner, at) => {
      const next = loop[(at + 1) % loop.length]!
      if (edges.has(edgeOf(next.key, corner.key))) return undefined
      const line = lineOf(corner.vertex.p, next.vertex.p)
      const stops = lines.get(line.key) ?? []
      lines.set(line.key, stops)
      stops.push(
        { t: dot3(corner.vertex.p, line.d), p: corner.vertex.p },
        { t: dot3(next.vertex.p, line.d), p: next.vertex.p },
      )
      return line
    }),
  )
  for (const stops of lines.values()) {
    stops.sort((x, y) => x.t - y.t)
    spend(stops.length)
  }
  return loops.map((loop, index) => {
    const out: Vertex[] = []
    loop.forEach((corner, at) => {
      out.push(corner.vertex)
      const line = opened[index]![at]
      if (!line) return
      const next = loop[(at + 1) % loop.length]!
      const stops = lines.get(line.key)!
      const from = dot3(corner.vertex.p, line.d)
      const to = dot3(next.vertex.p, line.d)
      const inner = stops.filter(
        ({ t }) => t > Math.min(from, to) + weldFacts.weld && t < Math.max(from, to) - weldFacts.weld,
      )
      spend(stops.length)
      if (from > to) inner.reverse()
      let last = Number.NaN
      for (const { t, p } of inner) {
        if (Math.abs(t - last) <= weldFacts.weld) continue
        last = t
        out.push({ p, n: between(corner.vertex, next.vertex, (t - from) / (to - from)).n })
      }
    })
    return out
  })
}
