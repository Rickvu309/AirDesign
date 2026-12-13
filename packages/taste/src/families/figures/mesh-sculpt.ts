import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { type Emit, type Vertex, refuse } from "./mesh-math.js"
import { type Box, type Distance, type Raw, builders, isRaw, kinds, size } from "./sculpt-primitives.js"

const sculptFacts = counts({
  fewestCells: 16,
  mostCells: 96,
  cells: 48,
  mostPrimitives: 64,
  mostPieces: 256,
  work: 60_000_000,
  brick: 8,
  thinnest: 2,
  pad: 3,
  quarter: 0.25,
  probe: 0.25,
  far: 2,
  hundredths: 100,
})

type Piece = { distance: Distance; bounds: Box; shape: { subtract: boolean; blend: number } }
const shared = ["kind", "subtract", "blend"]
const fields = ["primitives", "blend", "resolution"]
function blendOf(value: unknown, label: string): number {
  return value === undefined ? 0 : size(value, label, 0)
}

function read(raw: Raw) {
  const stray = Object.keys(raw).find((key) => key !== "kind" && !fields.includes(key))
  if (stray !== undefined) refuse(`a sculpt takes ${fields.join(", ")}, not ${stray}`)
  const resolution = raw.resolution === undefined ? sculptFacts.cells : raw.resolution
  if (
    typeof resolution !== "number" ||
    !Number.isInteger(resolution) ||
    resolution < sculptFacts.fewestCells ||
    resolution > sculptFacts.mostCells
  )
    refuse(
      `a sculpt needs resolution as a whole number from ${String(sculptFacts.fewestCells)} to ${String(sculptFacts.mostCells)}`,
    )
  const blend = blendOf(raw.blend, "blend")
  const given = raw.primitives
  if (!Array.isArray(given) || !given.length || given.length > sculptFacts.mostPrimitives)
    refuse(`a sculpt needs primitives as a list of 1 to ${String(sculptFacts.mostPrimitives)} entries`)
  const shapes = given.map((entry: unknown, at) => {
    const label = `primitive ${String(at + 1)}`
    if (!isRaw(entry)) refuse(`give ${label} as an object with a kind`)
    const kind = entry.kind
    const known = typeof kind === "string" && Object.hasOwn(kinds, kind) ? kinds[kind] : undefined
    if (!known) refuse(`a sculpt primitive's kind is one of ${Object.keys(kinds).join(", ")}`)
    const strayField = Object.keys(entry).find((key) => !shared.includes(key) && !known.includes(key))
    if (strayField !== undefined)
      refuse(`a sculpt ${String(kind)} takes ${known.join(", ")}, subtract, blend, not ${strayField}`)
    if (entry.subtract !== undefined && typeof entry.subtract !== "boolean")
      refuse(`${label} subtract is true or false`)
    const subtract = entry.subtract === true
    if (subtract && at === 0) refuse("a sculpt's first primitive adds: put the subtract after what it cuts")
    const named = `${label} (${String(kind)})`
    return {
      label: named,
      subtract,
      blend: entry.blend === undefined ? blend : blendOf(entry.blend, named + " blend"),
      ...builders[kind as string]!(entry, named),
    }
  })
  const pieces = shapes.reduce((sum, s) => sum + s.distances.length, 0)
  if (pieces > sculptFacts.mostPieces)
    refuse(
      `a sculpt holds ${String(sculptFacts.mostPieces)} capsule segments and primitives in all, here ${String(pieces)}: use fewer capsule points`,
    )
  return { resolution, shapes }
}

function smoothMin(a: number, b: number, k: number) {
  if (k <= 0) return Math.min(a, b)
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * sculptFacts.quarter
}

function field(pieces: readonly Piece[]): Distance {
  return (x, y, z) => {
    let value = Infinity
    for (let i = 0; i < pieces.length;) {
      const piece = pieces[i++]!
      const { subtract, blend } = piece.shape
      let d = piece.distance(x, y, z)
      while (i < pieces.length && pieces[i]!.shape === piece.shape) d = Math.min(d, pieces[i++]!.distance(x, y, z))
      value = subtract ? -smoothMin(-value, d, blend) : smoothMin(value, d, blend)
    }
    return value
  }
}

export function sculpt(raw: unknown, emit: Emit): void {
  if (!isRaw(raw)) refuse("give each shape as an object with a kind")
  const { resolution, shapes } = read(raw)
  const pieces: Piece[] = shapes.flatMap((shape) => shape.distances.map((d) => ({ ...d, shape })))
  const grow = shapes.reduce(
    (extent, shape, index) => (index === 0 || shape.subtract ? extent : -smoothMin(-extent, 0, shape.blend)),
    0,
  )
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity]
  for (const piece of pieces)
    if (!piece.shape.subtract)
      for (let axis = 0; axis < figureFacts.triple; axis++) {
        lo[axis] = Math.min(lo[axis]!, piece.bounds[axis]! - grow)
        hi[axis] = Math.max(hi[axis]!, piece.bounds[axis + figureFacts.triple]! + grow)
      }
  const reach = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!)
  const cell = reach / resolution
  for (const s of shapes) {
    if (s.hole !== undefined && s.hole < sculptFacts.thinnest * cell)
      refuse(`${s.label} has a hole narrower than two cells: reduce tube or increase radius`)
    if (s.thinnest < sculptFacts.thinnest * cell) {
      const needed = Math.ceil((reach * sculptFacts.thinnest) / s.thinnest)
      const round = (value: number) => String(Math.round(value * sculptFacts.hundredths) / sculptFacts.hundredths)
      refuse(
        `${s.label} is ${round(s.thinnest)} thick and this sculpt keeps features from ${round(sculptFacts.thinnest * cell)}: ` +
          (needed <= sculptFacts.mostCells
            ? `raise resolution to ${String(needed)} or thicken it`
            : `thicken it to ${round(sculptFacts.thinnest * (reach / sculptFacts.mostCells))} at resolution ${String(sculptFacts.mostCells)}, or make it its own part`),
      )
    }
  }
  const counts = lo.map((low, axis) => Math.ceil((hi[axis]! - low) / cell) + 2 * sculptFacts.pad)
  const [nx, ny, nz] = counts as [number, number, number]
  const origin = lo.map((low) => low - sculptFacts.pad * cell) as unknown as Point
  const px = nx + 1,
    py = ny + 1,
    pz = nz + 1
  const values = new Float64Array(px * py * pz)
  const margin = Math.max(...shapes.map((s) => s.blend)) + sculptFacts.pad * cell
  const brick = sculptFacts.brick
  const bx = Math.ceil(px / brick),
    by = Math.ceil(py / brick),
    bz = Math.ceil(pz / brick)
  const near: (readonly Piece[])[] = []
  let work = 0
  for (let k = 0; k < bz; k++)
    for (let j = 0; j < by; j++)
      for (let i = 0; i < bx; i++) {
        const from = [i * brick, j * brick, k * brick].map((c, axis) => origin[axis]! + c * cell - margin)
        const to = [i, j, k].map(
          (c, axis) => origin[axis]! + Math.min((c + 1) * brick - 1, counts[axis]!) * cell + margin,
        )
        const found = pieces.filter((piece) =>
          [0, 1, 2].every(
            (axis) => piece.bounds[axis]! <= to[axis]! && piece.bounds[axis + figureFacts.triple]! >= from[axis]!,
          ),
        )
        near.push(found)
        work += found.length * brick ** figureFacts.triple
      }
  if (work > sculptFacts.work)
    refuse(
      `this sculpt needs ${work.toLocaleString("en-US")} samples and holds ${sculptFacts.work.toLocaleString("en-US")}: lower resolution or use fewer primitives`,
    )
  const fields = near.map(field)
  const brickOf = (i: number, j: number, k: number) =>
    Math.floor(i / brick) + bx * (Math.floor(j / brick) + by * Math.floor(k / brick))
  const index = (i: number, j: number, k: number) => i + px * (j + py * k)
  const far = sculptFacts.far * (brick / 2) * Math.sqrt(figureFacts.triple) * cell
  for (let k = 0; k < bz; k++)
    for (let j = 0; j < by; j++)
      for (let i = 0; i < bx; i++) {
        const b = i + bx * (j + by * k)
        const f = fields[b]!
        const middle = (c: number, axis: number) => origin[axis]! + (c * brick + (brick - 1) / 2) * cell
        const centre = near[b]!.length ? f(middle(i, 0), middle(j, 1), middle(k, 2)) : margin
        const fill = Math.abs(centre) > far || !near[b]!.length
        for (let c = k * brick; c < Math.min((k + 1) * brick, pz); c++)
          for (let r = j * brick; r < Math.min((j + 1) * brick, py); r++)
            for (let q = i * brick; q < Math.min((i + 1) * brick, px); q++)
              values[index(q, r, c)] = fill
                ? centre
                : f(origin[0] + q * cell, origin[1] + r * cell, origin[2] + c * cell)
      }
  const cellIndex = new Int32Array(nx * ny * nz).fill(-1)
  const spots: number[] = []
  const normals: number[] = []
  const cube = 2 ** figureFacts.triple
  const corners = Array.from({ length: cube }, (_, c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1] as const)
  const edges = corners.flatMap((_, a) =>
    Array.from({ length: figureFacts.triple }, (_, axis) => 1 << axis)
      .filter((bit) => !(a & bit))
      .map((bit) => [a, a | bit] as const),
  )
  const sample = new Float64Array(cube)
  const probe = cell * sculptFacts.probe
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        let inside = 0
        for (let c = 0; c < cube; c++) {
          const [di, dj, dk] = corners[c]!
          sample[c] = values[index(i + di, j + dj, k + dk)]!
          if (sample[c]! < 0) inside++
        }
        if (inside === 0 || inside === cube) continue
        let sx = 0,
          sy = 0,
          sz = 0,
          crossings = 0
        for (const [a, b] of edges) {
          const va = sample[a]!,
            vb = sample[b]!
          if (va < 0 === vb < 0) continue
          const t = va / (va - vb)
          const ca = corners[a]!,
            cb = corners[b]!
          sx += ca[0] + (cb[0] - ca[0]) * t
          sy += ca[1] + (cb[1] - ca[1]) * t
          sz += ca[2] + (cb[2] - ca[2]) * t
          crossings++
        }
        const x = origin[0] + (i + sx / crossings) * cell,
          y = origin[1] + (j + sy / crossings) * cell,
          z = origin[2] + (k + sz / crossings) * cell
        const f = fields[brickOf(i, j, k)]!
        const gx = f(x + probe, y, z) - f(x - probe, y, z),
          gy = f(x, y + probe, z) - f(x, y - probe, z),
          gz = f(x, y, z + probe) - f(x, y, z - probe)
        const size = Math.hypot(gx, gy, gz) || 1
        cellIndex[i + nx * (j + ny * k)] = spots.length / figureFacts.triple
        spots.push(x, y, z)
        normals.push(gx / size, gy / size, gz / size)
      }
  if (!spots.length) refuse("this sculpt has no surface: reduce the subtract cut or raise resolution")
  const vertex = (at: number): Vertex => {
    const s = at * figureFacts.triple
    return {
      p: [spots[s]!, spots[s + 1]!, spots[s + 2]!],
      n: [normals[s]!, normals[s + 1]!, normals[s + 2]!],
    }
  }
  const cellAt = (i: number, j: number, k: number) => cellIndex[i + nx * (j + ny * k)]!
  const square = (a: number, b: number, c: number, d: number, flip: boolean) => {
    const [va, vb, vc, vd] = (flip ? [a, d, c, b] : [a, b, c, d]).map(vertex) as [Vertex, Vertex, Vertex, Vertex]
    const across = (u: Vertex, w: Vertex) => Math.hypot(u.p[0] - w.p[0], u.p[1] - w.p[1], u.p[2] - w.p[2])
    if (across(va, vc) <= across(vb, vd)) {
      emit(va, vb, vc)
      emit(va, vc, vd)
    } else {
      emit(va, vb, vd)
      emit(vb, vc, vd)
    }
  }
  for (let k = 1; k < nz; k++)
    for (let j = 1; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = values[index(i, j, k)]!,
          b = values[index(i + 1, j, k)]!
        if (a < 0 === b < 0) continue
        square(cellAt(i, j - 1, k - 1), cellAt(i, j, k - 1), cellAt(i, j, k), cellAt(i, j - 1, k), b < 0)
      }
  for (let k = 1; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 1; i < nx; i++) {
        const a = values[index(i, j, k)]!,
          b = values[index(i, j + 1, k)]!
        if (a < 0 === b < 0) continue
        square(cellAt(i - 1, j, k - 1), cellAt(i - 1, j, k), cellAt(i, j, k), cellAt(i, j, k - 1), b < 0)
      }
  for (let k = 0; k < nz; k++)
    for (let j = 1; j < ny; j++)
      for (let i = 1; i < nx; i++) {
        const a = values[index(i, j, k)]!,
          b = values[index(i, j, k + 1)]!
        if (a < 0 === b < 0) continue
        square(cellAt(i - 1, j - 1, k), cellAt(i, j - 1, k), cellAt(i, j, k), cellAt(i - 1, j, k), b < 0)
      }
}

export const isSculpt = (shape: unknown): shape is Raw => isRaw(shape) && shape.kind === "sculpt"
