import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { type Emit, dot3, length, meshFacts, radiansPer, refuse, sub } from "./mesh-math.js"

const smoothFacts = counts({
  mostLevels: 4,
  mostTriangles: 120_000,
  mostTurn: 180,
  quad: 4,
  split: 4,
  sharpEnds: 2,
  edgeParts: 8,
  rimParts: 6,
  loopEdge: 3,
  valenceThree: 3,
  threeBeta: 0.1875,
  ringBeta: 0.375,
})

const xyz = figureFacts.triple

type Mesh = { at: Float64Array; faces: number[][]; sharp: Set<number> }

const own = (shape: Readonly<Record<string, unknown>>, key: string) => shape[key] !== undefined

export const smoothFields = ["subdivide", "creases", "smooth"] as const

export function wantsSmooth(shape: Readonly<Record<string, unknown>>, faces: readonly (readonly number[])[]) {
  return smoothFields.some((key) => own(shape, key)) || faces.some((face) => face.length === smoothFacts.quad)
}

function levelsOf(value: unknown) {
  if (value === undefined) return 0
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > smoothFacts.mostLevels)
    refuse(`a mesh needs subdivide as a whole number from 1 to ${String(smoothFacts.mostLevels)}`)
  return value
}

function turnOf(value: unknown) {
  if (value === undefined) return meshFacts.creaseTurn
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > smoothFacts.mostTurn)
    refuse(`a mesh needs smooth as a number from 0 to ${String(smoothFacts.mostTurn)} degrees`)
  return value
}

const edgeKey = (a: number, b: number, count: number) => (a < b ? a * count + b : b * count + a)

type Edges = { ends: number[]; faces: number[][]; index: Map<number, number> }

function edgesOf(count: number, faces: readonly (readonly number[])[]): Edges {
  const index = new Map<number, number>()
  const ends: number[] = []
  const owners: number[][] = []
  faces.forEach((face, at) => {
    for (let slot = 0; slot < face.length; slot++) {
      const a = face[slot]!
      const b = face[(slot + 1) % face.length]!
      const id = edgeKey(a, b, count)
      let edge = index.get(id)
      if (edge === undefined) {
        edge = ends.length / 2
        index.set(id, edge)
        ends.push(a, b)
        owners.push([])
      }
      const list = owners[edge]!
      if (list.length === 2)
        refuse(`mesh vertices ${String(a)} and ${String(b)} share an edge with more than two faces: split them apart`)
      list.push(at)
    }
  })
  return { ends, faces: owners, index }
}

function creasesOf(raw: unknown, count: number, edges: Edges): Set<number> {
  const sharp = new Set<number>()
  if (raw === undefined) return sharp
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > meshFacts.mostFaces)
    refuse(`a mesh needs creases as a list of 1 to ${String(meshFacts.mostFaces)} [vertex, vertex] pairs`)
  raw.forEach((pair: unknown, at) => {
    if (
      !Array.isArray(pair) ||
      pair.length !== smoothFacts.sharpEnds ||
      !pair.every((end: unknown) => Number.isInteger(end) && (end as number) >= 0 && (end as number) < count)
    )
      refuse(`give each mesh crease as 2 vertex numbers from 0 to ${String(count - 1)}`)
    const [a, b] = pair as [number, number]
    const id = edgeKey(a, b, count)
    if (a === b || !edges.index.has(id))
      refuse(
        `mesh crease ${String(at + 1)} joins vertices ${String(a)} and ${String(b)}, which share no face edge: name two corners of one face side by side`,
      )
    sharp.add(id)
  })
  return sharp
}

function trianglesAfter(faces: readonly (readonly number[])[], levels: number) {
  if (!levels) return faces.reduce((sum, face) => sum + face.length - 2, 0)
  if (faces.every((face) => face.length === figureFacts.triple)) return faces.length * smoothFacts.split ** levels
  return 2 * faces.reduce((sum, face) => sum + face.length, 0) * smoothFacts.split ** (levels - 1)
}

const point = (at: Float64Array, index: number): Point => [at[xyz * index]!, at[xyz * index + 1]!, at[xyz * index + 2]!]

function catmullClark({ at, faces, sharp }: Mesh): Mesh {
  const count = at.length / xyz
  const edges = edgesOf(count, faces)
  const edgeCount = edges.ends.length / 2
  const next = new Float64Array(xyz * (count + edgeCount + faces.length))
  const facePoint = (f: number) => count + edgeCount + f
  faces.forEach((face, f) => {
    for (const v of face)
      for (let axis = 0; axis < xyz; axis++) next[xyz * facePoint(f) + axis]! += at[xyz * v + axis]! / face.length
  })
  const hard = (edge: number) =>
    edges.faces[edge]!.length < 2 || sharp.has(edgeKey(edges.ends[2 * edge]!, edges.ends[2 * edge + 1]!, count))
  const valence = new Float64Array(count)
  const creased = new Float64Array(count)
  const rims = new Float64Array(xyz * count)
  const mids = new Float64Array(xyz * count)
  const around = new Float64Array(xyz * count)
  const faceCount = new Float64Array(count)
  for (let edge = 0; edge < edgeCount; edge++) {
    const a = edges.ends[2 * edge]!
    const b = edges.ends[2 * edge + 1]!
    const owners = edges.faces[edge]!
    const sharpEdge = hard(edge)
    const target = xyz * (count + edge)
    for (let axis = 0; axis < xyz; axis++) {
      const half = (at[xyz * a + axis]! + at[xyz * b + axis]!) / 2
      next[target + axis] = sharpEdge
        ? half
        : (at[xyz * a + axis]! +
            at[xyz * b + axis]! +
            next[xyz * facePoint(owners[0]!) + axis]! +
            next[xyz * facePoint(owners[1]!) + axis]!) /
          smoothFacts.quad
      mids[xyz * a + axis]! += half
      mids[xyz * b + axis]! += half
      if (sharpEdge) {
        rims[xyz * a + axis]! += at[xyz * b + axis]!
        rims[xyz * b + axis]! += at[xyz * a + axis]!
      }
    }
    valence[a]!++
    valence[b]!++
    if (sharpEdge) {
      creased[a]!++
      creased[b]!++
    }
  }
  faces.forEach((face, f) => {
    for (const v of face) {
      faceCount[v]!++
      for (let axis = 0; axis < xyz; axis++) around[xyz * v + axis]! += next[xyz * facePoint(f) + axis]!
    }
  })
  for (let v = 0; v < count; v++) {
    const n = valence[v]!
    for (let axis = 0; axis < xyz; axis++) {
      const here = at[xyz * v + axis]!
      next[xyz * v + axis] =
        creased[v]! > smoothFacts.sharpEnds || !n
          ? here
          : creased[v] === smoothFacts.sharpEnds
            ? (smoothFacts.rimParts * here + rims[xyz * v + axis]!) / smoothFacts.edgeParts
            : (around[xyz * v + axis]! / faceCount[v]! + (2 * mids[xyz * v + axis]!) / n + (n - xyz) * here) / n
    }
  }
  const edgeAt = (a: number, b: number) => count + edges.index.get(edgeKey(a, b, count))!
  const made: number[][] = []
  faces.forEach((face, f) => {
    face.forEach((v, slot) => {
      const after = face[(slot + 1) % face.length]!
      const before = face[(slot + face.length - 1) % face.length]!
      made.push([v, edgeAt(v, after), facePoint(f), edgeAt(before, v)])
    })
  })
  return { at: next, faces: made, sharp: splitSharp(edges, sharp, count, next.length / xyz) }
}

function splitSharp(edges: Edges, sharp: Set<number>, count: number, total: number) {
  const kept = new Set<number>()
  for (let edge = 0; edge < edges.ends.length / 2; edge++) {
    const a = edges.ends[2 * edge]!
    const b = edges.ends[2 * edge + 1]!
    if (!sharp.has(edgeKey(a, b, count))) continue
    kept.add(edgeKey(a, count + edge, total))
    kept.add(edgeKey(b, count + edge, total))
  }
  return kept
}

function loop({ at, faces, sharp }: Mesh): Mesh {
  const count = at.length / xyz
  const edges = edgesOf(count, faces)
  const edgeCount = edges.ends.length / 2
  const next = new Float64Array(xyz * (count + edgeCount))
  const hard = (edge: number) =>
    edges.faces[edge]!.length < 2 || sharp.has(edgeKey(edges.ends[2 * edge]!, edges.ends[2 * edge + 1]!, count))
  const opposite = (f: number, a: number, b: number) => faces[f]!.find((v) => v !== a && v !== b)!
  const valence = new Float64Array(count)
  const creased = new Float64Array(count)
  const ring = new Float64Array(xyz * count)
  const rims = new Float64Array(xyz * count)
  for (let edge = 0; edge < edgeCount; edge++) {
    const a = edges.ends[2 * edge]!
    const b = edges.ends[2 * edge + 1]!
    const owners = edges.faces[edge]!
    const sharpEdge = hard(edge)
    const far = sharpEdge ? [] : owners.map((f) => opposite(f, a, b))
    for (let axis = 0; axis < xyz; axis++) {
      const pa = at[xyz * a + axis]!
      const pb = at[xyz * b + axis]!
      next[xyz * (count + edge) + axis] = sharpEdge
        ? (pa + pb) / 2
        : (smoothFacts.loopEdge * (pa + pb) + at[xyz * far[0]! + axis]! + at[xyz * far[1]! + axis]!) /
          smoothFacts.edgeParts
      ring[xyz * a + axis]! += pb
      ring[xyz * b + axis]! += pa
      if (sharpEdge) {
        rims[xyz * a + axis]! += pb
        rims[xyz * b + axis]! += pa
      }
    }
    valence[a]!++
    valence[b]!++
    if (sharpEdge) {
      creased[a]!++
      creased[b]!++
    }
  }
  for (let v = 0; v < count; v++) {
    const n = valence[v]!
    const beta = n === smoothFacts.valenceThree ? smoothFacts.threeBeta : smoothFacts.ringBeta / n
    for (let axis = 0; axis < xyz; axis++) {
      const here = at[xyz * v + axis]!
      next[xyz * v + axis] =
        creased[v]! > smoothFacts.sharpEnds || !n
          ? here
          : creased[v] === smoothFacts.sharpEnds
            ? (smoothFacts.rimParts * here + rims[xyz * v + axis]!) / smoothFacts.edgeParts
            : here * (1 - n * beta) + beta * ring[xyz * v + axis]!
    }
  }
  const edgeAt = (a: number, b: number) => count + edges.index.get(edgeKey(a, b, count))!
  const made: number[][] = []
  for (const [a, b, c] of faces as [number, number, number][]) {
    const ab = edgeAt(a, b)
    const bc = edgeAt(b, c)
    const ca = edgeAt(c, a)
    made.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca])
  }
  return { at: next, faces: made, sharp: splitSharp(edges, sharp, count, next.length / xyz) }
}

function find(parent: Int32Array, at: number): number {
  let root = at
  while (parent[root] !== root) root = parent[root]!
  while (parent[at] !== root) {
    const up = parent[at]!
    parent[at] = root
    at = up
  }
  return root
}

function shade({ at, faces, sharp }: Mesh, turn: number, emit: Emit) {
  const count = at.length / xyz
  const tris: number[] = []
  for (const face of faces)
    for (let slot = 1; slot + 1 < face.length; slot++) tris.push(face[0]!, face[slot]!, face[slot + 1]!)
  const total = tris.length / xyz
  const normals = new Float64Array(tris.length)
  for (let t = 0; t < total; t++) {
    const [a, b, c] = [point(at, tris[xyz * t]!), point(at, tris[xyz * t + 1]!), point(at, tris[xyz * t + 2]!)]
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    normals[xyz * t] = u[1]! * v[2]! - u[2]! * v[1]!
    normals[xyz * t + 1] = u[2]! * v[0]! - u[0]! * v[2]!
    normals[xyz * t + 2] = u[0]! * v[1]! - u[1]! * v[0]!
  }
  const size = (t: number) => Math.hypot(normals[xyz * t]!, normals[xyz * t + 1]!, normals[xyz * t + 2]!) || 1
  const least = Math.cos(turn * radiansPer) - figureFacts.slack
  const parent = Int32Array.from({ length: tris.length }, (_, at) => at)
  const seen = new Map<number, number>()
  for (let t = 0; t < total; t++)
    for (let slot = 0; slot < xyz; slot++) {
      const a = tris[xyz * t + slot]!
      const b = tris[xyz * t + ((slot + 1) % xyz)]!
      const id = edgeKey(a, b, count)
      const other = seen.get(id)
      if (other === undefined) {
        seen.set(id, t)
        continue
      }
      if (sharp.has(id)) continue
      const facing =
        (normals[xyz * t]! * normals[xyz * other]! +
          normals[xyz * t + 1]! * normals[xyz * other + 1]! +
          normals[xyz * t + 2]! * normals[xyz * other + 2]!) /
        (size(t) * size(other))
      if (facing < least) continue
      for (const v of [a, b]) {
        const mine = xyz * t + tris.slice(xyz * t, xyz * t + xyz).indexOf(v)
        const theirs = xyz * other + tris.slice(xyz * other, xyz * other + xyz).indexOf(v)
        parent[find(parent, mine)] = find(parent, theirs)
      }
    }
  const sums = new Float64Array(xyz * tris.length)
  for (let corner = 0; corner < tris.length; corner++) {
    const root = find(parent, corner)
    const t = Math.floor(corner / xyz)
    const slot = corner - xyz * t
    const here = point(at, tris[corner]!)
    const one = sub(point(at, tris[xyz * t + ((slot + 1) % xyz)]!), here)
    const two = sub(point(at, tris[xyz * t + ((slot + 2) % xyz)]!), here)
    const spread = Math.acos(Math.max(-1, Math.min(1, dot3(one, two) / (length(one) * length(two) || 1))))
    const weight = spread / size(t)
    for (let axis = 0; axis < xyz; axis++) sums[xyz * root + axis]! += normals[xyz * t + axis]! * weight
  }
  const vertex = (corner: number) => {
    const root = find(parent, corner)
    const n: Point = [sums[xyz * root]!, sums[xyz * root + 1]!, sums[xyz * root + 2]!]
    const reach = Math.hypot(...n) || 1
    return { p: point(at, tris[corner]!), n: [n[0] / reach, n[1] / reach, n[2] / reach] as Point }
  }
  for (let t = 0; t < total; t++) emit(vertex(xyz * t), vertex(xyz * t + 1), vertex(xyz * t + 2))
}

export function smoothMesh(
  shape: Readonly<Record<string, unknown>>,
  vertices: readonly Point[],
  faces: readonly (readonly number[])[],
  emit: Emit,
) {
  if (shape.normals !== undefined) refuse("mesh normals cannot go with subdivide, creases, smooth or 4-sided faces")
  const levels = levelsOf(shape.subdivide)
  const turn = turnOf(shape.smooth)
  const made = trianglesAfter(faces, levels)
  if (made > smoothFacts.mostTriangles) {
    let fewer = levels - 1
    while (fewer > 0 && trianglesAfter(faces, fewer) > smoothFacts.mostTriangles) fewer--
    refuse(
      `this mesh subdivided ${String(levels)} times makes ${made.toLocaleString("en-US")} triangles and a part holds up to ${smoothFacts.mostTriangles.toLocaleString("en-US")}: ${fewer ? `subdivide ${String(fewer)} times` : "leave out subdivide"} or give fewer faces`,
    )
  }
  const edges = edgesOf(vertices.length, faces)
  let mesh: Mesh = {
    at: Float64Array.from(vertices.flat()),
    faces: faces.map((face) => [...face]),
    sharp: creasesOf(shape.creases, vertices.length, edges),
  }
  const triangles = faces.every((face) => face.length === figureFacts.triple)
  for (let level = 0; level < levels; level++) mesh = triangles ? loop(mesh) : catmullClark(mesh)
  shade(mesh, turn, emit)
}
