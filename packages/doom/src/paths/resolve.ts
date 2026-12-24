import type { Point } from "../model/index.js"
import { free, type Ring, type Spend } from "./flatten.js"

type Edge = { ax: number; ay: number; bx: number; by: number; owner: number }
type Merged = { ax: number; ay: number; bx: number; by: number; delta: Int32Array }
type Arc = { from: number; to: number; dx: number; dy: number; used: boolean }

const span = 1e7
const hair = 1e-3
const spot = (x: number, y: number) => x * 16_777_216 + y

const orient = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
  (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)

type Segment = { ax: number; ay: number; bx: number; by: number }

function cellSize(edges: readonly Segment[]) {
  let total = 0
  for (const e of edges) total += Math.max(Math.abs(e.bx - e.ax), Math.abs(e.by - e.ay))
  return Math.max(64, Math.min(span / 4, (2 * total) / Math.max(1, edges.length)))
}

function covered(e: Segment, cell: number, margin: number, visit: (key: number) => void) {
  const columns = Math.floor(span / cell) + 4
  const low = Math.min(e.ay, e.by),
    high = Math.max(e.ay, e.by)
  const xAt = (y: number) =>
    e.ay === e.by ? e.ax : e.ax + ((Math.min(high, Math.max(low, y)) - e.ay) * (e.bx - e.ax)) / (e.by - e.ay)
  for (let row = Math.floor((low - margin) / cell); row <= Math.floor((high + margin) / cell); row++) {
    const y0 = Math.max(low - margin, row * cell),
      y1 = Math.min(high + margin, (row + 1) * cell)
    const flat = e.ay === e.by
    const x0 = (flat ? Math.min(e.ax, e.bx) : Math.min(xAt(y0), xAt(y1))) - margin
    const x1 = (flat ? Math.max(e.ax, e.bx) : Math.max(xAt(y0), xAt(y1))) + margin
    for (let column = Math.floor(x0 / cell); column <= Math.floor(x1 / cell); column++)
      visit((row + 2) * columns + column + 2)
  }
}

function crossings(edges: readonly Edge[], cuts: number[][], cell: number, spend: Spend) {
  const cells = new Map<number, number[]>()
  edges.forEach((e, i) =>
    covered(e, cell, 1, (key) => {
      spend(200)
      const list = cells.get(key)
      if (list) list.push(i)
      else cells.set(key, [i])
    }),
  )
  const left = Float64Array.from(edges, (e) => Math.min(e.ax, e.bx)),
    right = Float64Array.from(edges, (e) => Math.max(e.ax, e.bx)),
    top = Float64Array.from(edges, (e) => Math.min(e.ay, e.by)),
    bottom = Float64Array.from(edges, (e) => Math.max(e.ay, e.by))
  const crossed = new Set<number>()
  for (const list of cells.values())
    for (let p = 0; p < list.length; p++) {
      spend(2 * (list.length - p))
      const i = list[p]!
      const e = edges[i]!
      const x0 = left[i]!,
        x1 = right[i]!,
        y0 = top[i]!,
        y1 = bottom[i]!
      for (let q = p + 1; q < list.length; q++) {
        const j = list[q]!
        if (left[j]! > x1 || right[j]! < x0 || top[j]! > y1 || bottom[j]! < y0) continue
        spend(30)
        const f = edges[j]!
        const o1 = orient(e.ax, e.ay, e.bx, e.by, f.ax, f.ay)
        const o2 = orient(e.ax, e.ay, e.bx, e.by, f.bx, f.by)
        if (o1 === 0 || o2 === 0 || o1 > 0 === o2 > 0) continue
        const o3 = orient(f.ax, f.ay, f.bx, f.by, e.ax, e.ay)
        const o4 = orient(f.ax, f.ay, f.bx, f.by, e.bx, e.by)
        if (o3 === 0 || o4 === 0 || o3 > 0 === o4 > 0) continue
        const pair = i * edges.length + j
        if (crossed.has(pair)) continue
        crossed.add(pair)
        spend(800)
        const t = o3 / (o3 - o4)
        const x = Math.round(e.ax + (e.bx - e.ax) * t)
        const y = Math.round(e.ay + (e.by - e.ay) * t)
        cuts[i]!.push(x, y)
        cuts[j]!.push(x, y)
      }
    }
}

const onLine = (e: Segment) => hair * Math.hypot(e.bx - e.ax, e.by - e.ay)
const inCell = (e: Segment) => (Math.abs(e.bx - e.ax) + Math.abs(e.by - e.ay) - 1) / 2

function snaps(edges: readonly Edge[], cuts: number[][], cell: number, within: typeof onLine, spend: Spend) {
  const columns = Math.floor(span / cell) + 4
  const seen = new Set<number>()
  const cells = new Map<number, number[]>()
  const add = (x: number, y: number) => {
    spend(550)
    const key = spot(x, y)
    if (seen.has(key)) return
    seen.add(key)
    const at = (Math.floor(y / cell) + 2) * columns + Math.floor(x / cell) + 2
    const list = cells.get(at)
    if (list) list.push(x, y)
    else cells.set(at, [x, y])
  }
  for (const e of edges) {
    add(e.ax, e.ay)
    add(e.bx, e.by)
  }
  for (const list of cuts) for (let i = 0; i < list.length; i += 2) add(list[i]!, list[i + 1]!)
  edges.forEach((e, index) => {
    const length2 = (e.bx - e.ax) ** 2 + (e.by - e.ay) ** 2
    const most = within(e)
    covered(e, cell, 1, (key) => {
      const list = cells.get(key)
      spend(170 + 6 * (list?.length ?? 0))
      if (!list) return
      for (let k = 0; k < list.length; k += 2) {
        const x = list[k]!,
          y = list[k + 1]!
        if ((x === e.ax && y === e.ay) || (x === e.bx && y === e.by)) continue
        const t = ((x - e.ax) * (e.bx - e.ax) + (y - e.ay) * (e.by - e.ay)) / length2
        if (t <= 0 || t >= 1) continue
        if (Math.abs(orient(e.ax, e.ay, e.bx, e.by, x, y)) > most) continue
        spend(300)
        cuts[index]!.push(x, y)
      }
    })
  })
}

function pieces(edges: readonly Edge[], cuts: number[][], spend: Spend): Edge[] {
  const out: Edge[] = []
  edges.forEach((e, index) => {
    const list = cuts[index]!
    spend(700 + 300 * list.length)
    const stops: { t: number; x: number; y: number }[] = [
      { t: 0, x: e.ax, y: e.ay },
      { t: 1, x: e.bx, y: e.by },
    ]
    const dx = e.bx - e.ax,
      dy = e.by - e.ay
    const length2 = dx * dx + dy * dy
    for (let i = 0; i < list.length; i += 2) {
      const x = list[i]!,
        y = list[i + 1]!
      stops.push({ t: ((x - e.ax) * dx + (y - e.ay) * dy) / length2, x, y })
    }
    stops.sort((a, b) => a.t - b.t)
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1]!,
        b = stops[i]!
      if (a.x === b.x && a.y === b.y) continue
      out.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, owner: e.owner })
    }
  })
  return out
}

function rounded(exact: readonly Edge[], spend: Spend): Edge[] {
  const cuts = exact.map((): number[] => [])
  snaps(exact, cuts, cellSize(exact), onLine, spend)
  return pieces(exact, cuts, spend).flatMap((e) => {
    const [ax, ay, bx, by] = [Math.round(e.ax), Math.round(e.ay), Math.round(e.bx), Math.round(e.by)]
    return ax === bx && ay === by ? [] : [{ ax, ay, bx, by, owner: e.owner }]
  })
}

function planar(raw: readonly Edge[], spend: Spend): Edge[] {
  let edges = raw
  for (let round = 0; round < 8; round++) {
    const cuts = edges.map((): number[] => [])
    const cell = cellSize(edges)
    crossings(edges, cuts, cell, spend)
    snaps(edges, cuts, cell, inCell, spend)
    const split = pieces(edges, cuts, spend)
    if (split.length === edges.length) break
    edges = split
  }
  return [...edges]
}

function merge(edges: readonly Edge[], owners: number, spend: Spend): Merged[] {
  const map = new Map<number, Map<number, Merged>>()
  for (const e of edges) {
    spend(400)
    const forward = e.ax < e.bx || (e.ax === e.bx && e.ay < e.by)
    const [ax, ay, bx, by] = forward ? [e.ax, e.ay, e.bx, e.by] : [e.bx, e.by, e.ax, e.ay]
    let from = map.get(spot(ax, ay))
    if (!from) {
      from = new Map()
      map.set(spot(ax, ay), from)
    }
    let m = from.get(spot(bx, by))
    if (!m) {
      spend(800 + 25 * owners)
      m = { ax, ay, bx, by, delta: new Int32Array(owners) }
      from.set(spot(bx, by), m)
    }
    m.delta[e.owner]! += forward ? 1 : -1
  }
  return [...map.values()].flatMap((from) => [...from.values()].filter((m) => m.delta.some((d) => d !== 0)))
}

function windings(edges: readonly Merged[], owners: number, cell: number, spend: Spend) {
  const rows = new Map<number, number[]>()
  const low = Float64Array.from(edges, (e) => Math.min(e.ay, e.by)),
    high = Float64Array.from(edges, (e) => Math.max(e.ay, e.by)),
    right = Float64Array.from(edges, (e) => Math.max(e.ax, e.bx)),
    x = Float64Array.from(edges, (e) => e.ax),
    y = Float64Array.from(edges, (e) => e.ay),
    slope = Float64Array.from(edges, (e) => (e.by === e.ay ? 0 : (e.bx - e.ax) / (e.by - e.ay))),
    turns = new Int32Array(edges.length * owners)
  edges.forEach((e, i) => {
    const sign = e.by > e.ay ? 1 : -1
    for (let k = 0; k < owners; k++) turns[i * owners + k] = sign * e.delta[k]!
    for (let row = Math.floor(low[i]! / cell); row <= Math.floor(high[i]! / cell); row++) {
      spend(100)
      const list = rows.get(row)
      if (list) list.push(i)
      else rows.set(row, [i])
    }
  })
  return edges.map((e, self) => {
    const px = (e.ax + e.bx) / 2,
      py = (e.ay + e.by) / 2
    const w = new Int32Array(owners)
    const row = rows.get(Math.floor(py / cell)) ?? []
    spend(400 + 25 * owners + 3 * row.length)
    for (const i of row) {
      if (low[i]! > py || high[i]! <= py || right[i]! < px - 1 || i === self) continue
      if (x[i]! + (py - y[i]!) * slope[i]! <= px) continue
      spend(40 + 8 * owners)
      for (let k = 0; k < owners; k++) w[k]! += turns[i * owners + k]!
    }
    return w
  })
}

function chain(arcs: Arc[], spend: Spend): number[][] {
  const out: number[][] = []
  const leaving = new Map<number, number[]>()
  arcs.forEach((a, i) => {
    const list = leaving.get(a.from)
    if (list) list.push(i)
    else leaving.set(a.from, [i])
  })
  for (let s = 0; s < arcs.length; s++) {
    if (arcs[s]!.used) continue
    const ring: number[] = []
    let current = s
    let closed = false
    for (let guard = 0; guard <= arcs.length; guard++) {
      const arc = arcs[current]!
      arc.used = true
      ring.push(arc.from)
      if (arc.to === arcs[s]!.from) {
        closed = true
        break
      }
      let best = -1,
        bestTurn = -Infinity
      const ways = leaving.get(arc.to) ?? []
      spend(200 + 50 * ways.length)
      for (const next of ways) {
        const n = arcs[next]!
        if (n.used) continue
        const turn = Math.atan2(arc.dx * n.dy - arc.dy * n.dx, arc.dx * n.dx + arc.dy * n.dy)
        if (turn > bestTurn) {
          bestTurn = turn
          best = next
        }
      }
      if (best < 0) break
      current = best
    }
    if (closed && ring.length > 2) out.push(ring)
  }
  return out
}

export function resolve(
  operands: readonly (readonly Ring[])[],
  inside: (w: Int32Array) => boolean,
  spend: Spend = free,
): Ring[] {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const rings of operands)
    for (const ring of rings)
      for (const p of ring) {
        left = Math.min(left, p.x)
        right = Math.max(right, p.x)
        top = Math.min(top, p.y)
        bottom = Math.max(bottom, p.y)
      }
  const extent = Math.max(right - left, bottom - top)
  if (!Number.isFinite(extent) || extent <= 0) return []
  const scale = span / extent
  const exact: Edge[] = []
  operands.forEach((rings, owner) => {
    for (const ring of rings) {
      spend(400 * ring.length)
      const grid = ring.map((p) => [(p.x - left) * scale, (p.y - top) * scale] as const)
      for (let i = 0; i < grid.length; i++) {
        const [ax, ay] = grid[i]!
        const [bx, by] = grid[(i + 1) % grid.length]!
        if (ax !== bx || ay !== by) exact.push({ ax, ay, bx, by, owner })
      }
    }
  })
  const edges = merge(planar(rounded(exact, spend), spend), operands.length, spend)
  const counts = windings(edges, operands.length, cellSize(edges) / 8, spend)
  const ids = new Map<number, number>()
  const xy: number[] = []
  const id = (x: number, y: number) => {
    const key = spot(x, y)
    let found = ids.get(key)
    if (found === undefined) {
      found = xy.length / 2
      ids.set(key, found)
      xy.push(x, y)
    }
    return found
  }
  const arcs: Arc[] = []
  edges.forEach((e, i) => {
    const probe = counts[i]!
    const other = new Int32Array(probe.length)
    const flat = e.ay === e.by
    const sign = flat ? -(e.bx > e.ax ? 1 : -1) : e.by > e.ay ? 1 : -1
    for (let k = 0; k < probe.length; k++) other[k] = probe[k]! + sign * e.delta[k]!
    const here = inside(probe),
      there = inside(other)
    if (here === there) return
    const upward = flat ? here : there
    const [ax, ay, bx, by] =
      (flat ? e.bx > e.ax : e.by > e.ay) === upward ? [e.ax, e.ay, e.bx, e.by] : [e.bx, e.by, e.ax, e.ay]
    arcs.push({ from: id(ax, ay), to: id(bx, by), dx: bx - ax, dy: by - ay, used: false })
  })
  return chain(arcs, spend).flatMap((ring) => {
    const kept = ring.filter((v, i) => {
      const a = ring[(i + ring.length - 1) % ring.length]!
      const b = ring[(i + 1) % ring.length]!
      return orient(xy[2 * a]!, xy[2 * a + 1]!, xy[2 * v]!, xy[2 * v + 1]!, xy[2 * b]!, xy[2 * b + 1]!) !== 0
    })
    if (kept.length < 3) return []
    const points: Point[] = kept.map((v) => ({ x: xy[2 * v]! / scale + left, y: xy[2 * v + 1]! / scale + top }))
    return [points]
  })
}
