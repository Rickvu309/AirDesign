import { counts } from "../../tree/index.js"
import { distinct, type Look, type RawModel, type RawPart, refuse } from "./model.js"
import { pack, packedFacts } from "../packed/index.js"

export const fitFacts = counts({
  size: 100,
  parts: 48,
  looks: 24,
  bytes: 48_000,
  leastBytes: 4000,
  mostBytes: 60_000,
  coarsest: 8,
  finest: 4096,
  tries: 8,
  spare: 8,
  perTriangle: 5,
  partBytes: 140,
  cells: 131_072,
  rounding: 1000,
  gamma: 2.2,
  channel: 255,
})

type Part = { name: string; look: number; positions: Float64Array; indices: Uint32Array; size: number }

const span = (positions: Float64Array) => {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i++) {
    low[i % 3] = Math.min(low[i % 3]!, positions[i]!)
    high[i % 3] = Math.max(high[i % 3]!, positions[i]!)
  }
  return { low, high }
}

function normalised(parts: readonly RawPart[]) {
  const all = parts.map((p) => span(p.positions))
  const low = [0, 1, 2].map((axis) => Math.min(...all.map((s) => s.low[axis]!)))
  const high = [0, 1, 2].map((axis) => Math.max(...all.map((s) => s.high[axis]!)))
  const largest = Math.max(...high.map((h, axis) => h - low[axis]!))
  if (!(largest > 0) || !Number.isFinite(largest)) return refuse("the model has no size")
  const factor = fitFacts.size / largest
  const centre = [(low[0]! + high[0]!) / 2, (low[1]! + high[1]!) / 2, low[2]!]
  const placed = parts.map((part): Part => {
    const positions = part.positions.map((v, i) => (v - centre[i % 3]!) * factor)
    const { low: a, high: b } = span(positions)
    return { ...part, positions, size: Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!) }
  })
  return { placed, factor, dims: high.map((h, axis) => h - low[axis]!) }
}

function joined(name: string, look: number, group: readonly Part[]): Part {
  const positions = new Float64Array(group.reduce((n, p) => n + p.positions.length, 0))
  const indices = new Uint32Array(group.reduce((n, p) => n + p.indices.length, 0))
  let pAt = 0,
    iAt = 0
  for (const part of group) {
    positions.set(part.positions, pAt)
    for (let i = 0; i < part.indices.length; i++) indices[iAt + i] = part.indices[i]! + pAt / 3
    pAt += part.positions.length
    iAt += part.indices.length
  }
  return { name, look, positions, indices, size: Math.max(...group.map((p) => p.size)) }
}

function fewerLooks(looks: readonly Look[], parts: Part[], notes: string[]) {
  const used = [...new Set(parts.map((p) => p.look))]
  const map = new Map(used.map((look, at) => [look, at]))
  let kept = used.map((look) => looks[look]!)
  if (kept.length > fitFacts.looks) {
    const target = new Map<number, number>(kept.map((_, at) => [at, at]))
    const live = kept.map((_, at) => at)
    const gap = (a: Look, b: Look) =>
      Math.hypot(...a.color.map((c, i) => c - b.color[i]!), a.metalness - b.metalness, a.roughness - b.roughness)
    while (live.length > fitFacts.looks) {
      let best = [0, 1],
        least = Infinity
      for (let i = 0; i < live.length; i++)
        for (let j = i + 1; j < live.length; j++) {
          const d = gap(kept[live[i]!]!, kept[live[j]!]!)
          if (d < least) [least, best] = [d, [i, j]]
        }
      const gone = live.splice(best[1]!, 1)[0]!
      for (const [from, to] of target) if (to === gone) target.set(from, live[best[0]!]!)
    }
    notes.push(`Merged ${String(kept.length)} materials into ${String(fitFacts.looks)} by color.`)
    const order = new Map(live.map((at, n) => [at, n]))
    for (const [look, at] of map) map.set(look, order.get(target.get(at)!)!)
    kept = live.map((at) => kept[at]!)
  }
  for (const part of parts) part.look = map.get(part.look)!
  return kept
}

function fewerParts(parts: Part[], looks: readonly Look[], notes: string[]): Part[] {
  if (parts.length <= fitFacts.parts) return parts
  const bySize = [...parts].sort((a, b) => b.size - a.size)
  let keep = fitFacts.parts
  while (keep > 0 && keep + new Set(bySize.slice(keep).map((p) => p.look)).size > fitFacts.parts) keep--
  const rest = bySize.slice(keep)
  const groups = [...new Set(rest.map((p) => p.look))].map((look) =>
    joined(
      `${looks[look]!.name} parts`,
      look,
      rest.filter((p) => p.look === look),
    ),
  )
  notes.push(`Merged the ${String(rest.length)} smallest of ${String(parts.length)} parts by material.`)
  return [...bySize.slice(0, keep), ...groups]
}

function clustered(part: Part, cell: number): Part {
  if (cell <= 0) return part
  const ids = new Map<number, number>()
  const sums: number[] = []
  const counted: number[] = []
  const { positions: from } = part
  const slot = new Uint32Array(from.length / 3)
  const half = fitFacts.cells / 2
  for (let i = 0; i < slot.length; i++) {
    const x = Math.floor(from[i * 3]! / cell) + half,
      y = Math.floor(from[i * 3 + 1]! / cell) + half,
      z = Math.floor(from[i * 3 + 2]! / cell) + half
    const key = (x * fitFacts.cells + y) * fitFacts.cells + z
    let at = ids.get(key)
    if (at === undefined) {
      at = counted.length
      ids.set(key, at)
      sums.push(0, 0, 0)
      counted.push(0)
    }
    sums[at * 3]! += from[i * 3]!
    sums[at * 3 + 1]! += from[i * 3 + 1]!
    sums[at * 3 + 2]! += from[i * 3 + 2]!
    counted[at]!++
    slot[i] = at
  }
  const positions = Float64Array.from(sums, (v, i) => v / counted[Math.floor(i / 3)]!)
  const kept: number[] = []
  for (let t = 0; t + 2 < part.indices.length; t += 3) {
    const a = slot[part.indices[t]!]!,
      b = slot[part.indices[t + 1]!]!,
      c = slot[part.indices[t + 2]!]!
    if (a !== b && b !== c && a !== c) kept.push(a, b, c)
  }
  return { ...part, positions, indices: Uint32Array.from(kept) }
}

function area(parts: readonly Part[]) {
  let sum = 0
  for (const { positions: p, indices: i } of parts)
    for (let t = 0; t + 2 < i.length; t += 3) {
      const a = i[t]! * 3,
        b = i[t + 1]! * 3,
        c = i[t + 2]! * 3
      const ux = p[b]! - p[a]!,
        uy = p[b + 1]! - p[a + 1]!,
        uz = p[b + 2]! - p[a + 2]!
      const vx = p[c]! - p[a]!,
        vy = p[c + 1]! - p[a + 1]!,
        vz = p[c + 2]! - p[a + 2]!
      sum += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
    }
  return sum
}

type Packed = { name: string; look: number; at: number[]; data: string; triangles: number }

const round = (v: number) => Math.round(v * fitFacts.rounding) / fitFacts.rounding

function packAll(parts: readonly Part[], cell: number, budget: number) {
  const out: Packed[] = []
  let bytes = 0,
    triangles = 0
  for (const raw of parts) {
    const part = clustered(raw, cell)
    const { low, high } = span(part.positions)
    const at = low.map((l, axis) => round((l + high[axis]!) / 2))
    const local = part.positions.map((v, i) => v - at[i % 3]!)
    const done = pack(local, part.indices)
    if (!done) continue
    if (done.vertices > packedFacts.mostVertices || done.triangles > packedFacts.mostTriangles) return undefined
    out.push({ name: part.name, look: part.look, at, data: done.data, triangles: done.triangles })
    bytes += done.data.length + fitFacts.partBytes
    triangles += done.triangles
    if (bytes > budget) return undefined
  }
  return { out, bytes, triangles }
}

const hexOf = (color: readonly number[]) =>
  "#" +
  color
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, c)) ** (1 / fitFacts.gamma) * fitFacts.channel)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")

export type Imported = {
  readonly studio: { readonly materials: readonly Record<string, unknown>[] }
  readonly parts: readonly Record<string, unknown>[]
  readonly notes: readonly string[]
  readonly triangles: number
}

export function fit(model: RawModel, budget: number = fitFacts.bytes): Imported {
  const notes = [...model.notes]
  const raw = model.parts.filter((p) => p.indices.length && p.positions.length)
  if (!raw.length) return refuse("the file holds no triangles")
  const { placed, dims, factor } = normalised(raw)
  const looks = fewerLooks(model.looks, placed, notes)
  const parts = fewerParts(placed, looks, notes)
  const source = parts.reduce((n, p) => n + p.indices.length / 3, 0)
  let best = source > budget ? undefined : packAll(parts, 0, budget)
  if (!best) {
    const roughly = Math.sqrt((2 * area(parts)) / ((fitFacts.spare * budget) / fitFacts.perTriangle))
    let fine = Math.max(fitFacts.size / fitFacts.finest, roughly),
      coarse = fitFacts.size / fitFacts.coarsest
    const working = fine < coarse ? parts.map((part) => clustered(part, fine)) : parts
    for (let n = 0; n < fitFacts.tries; n++) {
      const cell = Math.sqrt(fine * coarse)
      const tried = packAll(working, cell, budget)
      if (tried) {
        best = tried
        coarse = cell
      } else fine = cell
    }
    best ??= packAll(working, coarse, budget)
    if (!best || !best.out.length) return refuse("the model is too large to fit even when simplified. Keep fewer parts")
    notes.push(
      `Simplified from ${source.toLocaleString("en")} to ${best.triangles.toLocaleString("en")} triangles to fit.`,
    )
  }
  if (!best.out.length) return refuse("the model has no faces with area")
  const dropped = parts.length - best.out.length
  if (dropped > 0) notes.push(`Left out ${String(dropped)} parts too small to keep.`)
  const size = dims.map((d) => round(d)).join(" x ")
  notes.unshift(`Scaled from ${size} model units by ${String(round(factor))} so the longest side is 100.`)
  const names = distinct(looks.map((l) => l.name))
  const partNames = distinct(best.out.map((p) => p.name))
  return {
    studio: {
      materials: looks.map((look, at) => ({
        name: names[at]!,
        color: hexOf(look.color),
        metalness: round(look.metalness),
        roughness: round(look.roughness),
        ...(look.transmission > 0 ? { transmission: round(look.transmission) } : {}),
        ...(look.emission > 0 ? { emission: round(look.emission) } : {}),
      })),
    },
    parts: best.out.map((part, at) => ({
      name: partNames[at]!,
      material: names[part.look]!,
      at: part.at,
      shape: { kind: "mesh", data: part.data },
    })),
    notes,
    triangles: best.triangles,
  }
}
