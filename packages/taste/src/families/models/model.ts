import { counts } from "../../tree/index.js"

export const modelCaps = counts({
  fileBytes: 64_000_000,
  triangles: 1_000_000,
  vertices: 3_000_000,
  nodes: 4096,
  depth: 64,
  meshes: 1024,
  primitives: 4096,
  materials: 256,
  accessors: 8192,
  corners: 64,
  nameLength: 40,
  line: 8192,
})

export class ModelRefusal extends Error {}

export const refuse = (note: string): never => {
  throw new ModelRefusal(note)
}

export type Look = {
  readonly name: string
  readonly color: readonly [number, number, number]
  readonly metalness: number
  readonly roughness: number
  readonly transmission: number
  readonly emission: number
}

export type RawPart = {
  readonly name: string
  readonly look: number
  readonly positions: Float64Array
  readonly indices: Uint32Array
}

export type RawModel = {
  readonly parts: RawPart[]
  readonly looks: Look[]
  readonly notes: string[]
}

export const plainLook = (name: string): Look => ({
  name,
  color: [0.58, 0.6, 0.62],
  metalness: 0,
  roughness: 0.42,
  transmission: 0,
  emission: 0,
})

export const tooMany =
  "the model has more than 1,000,000 triangles or 3,000,000 vertices. Simplify it in a 3D app first"

function capped(vertices: number, triangles: number) {
  if (vertices > modelCaps.vertices || triangles > modelCaps.triangles) refuse(tooMany)
}

export class Collected {
  triangles = 0
  vertices = 0
  add(vertices: number, triangles: number) {
    capped(this.vertices + vertices, this.triangles + triangles)
    this.vertices += vertices
    this.triangles += triangles
  }
  hold(vertices: number, triangles: number) {
    capped(this.vertices + vertices, this.triangles + triangles)
  }
}

export function cleanName(raw: unknown, fallback: string): string {
  const words = typeof raw === "string" ? raw.slice(0, modelCaps.nameLength * 4) : ""
  const plain = words
    .replace(/[^\p{L}\p{N} .()&+-]+/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .slice(0, modelCaps.nameLength)
  let end = plain.length
  while (end > 0 && !/[\p{L}\p{N}.)]/u.test(plain[end - 1]!)) end--
  return end === 0 ? fallback : plain.slice(0, end)
}

export function distinct(names: readonly string[]): string[] {
  const seen = new Set<string>()
  return names.map((name) => {
    let pick = name,
      n = 2
    while (seen.has(pick)) {
      const tail = " " + String(n++)
      pick = name.slice(0, modelCaps.nameLength - tail.length).trimEnd() + tail
    }
    seen.add(pick)
    return pick
  })
}

export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export function upright(positions: Float64Array, up: "y" | "z") {
  if (up === "z") return positions
  for (let i = 0; i < positions.length; i += 3) {
    const y = positions[i + 1]!
    positions[i + 1] = -positions[i + 2]!
    positions[i + 2] = y
  }
  return positions
}
