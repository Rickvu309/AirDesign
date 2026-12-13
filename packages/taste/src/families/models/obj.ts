import {
  Collected,
  cleanName,
  type Look,
  modelCaps,
  plainLook,
  type RawModel,
  type RawPart,
  refuse,
  upright,
} from "./model.js"

const palette: readonly (readonly [number, number, number])[] = [
  [0.58, 0.6, 0.62],
  [0.05, 0.16, 0.42],
  [0.6, 0.18, 0.05],
  [0.08, 0.32, 0.12],
  [0.7, 0.52, 0.1],
  [0.03, 0.03, 0.035],
]

type Open = { name: string; look: number; positions: number[]; indices: number[]; seen: Map<number, number> }

export function readObj(source: string, up: "y" | "z"): RawModel {
  const vertices: number[] = []
  const looks: Look[] = []
  const lookAt = new Map<string, number>()
  const parts: Open[] = []
  const total = new Collected()
  let object = "Model",
    look = -1,
    open: Open | undefined
  const lookOf = (name: string) => {
    let at = lookAt.get(name)
    if (at === undefined) {
      if (looks.length >= modelCaps.materials) return refuse("the file names more than 256 materials")
      at = looks.length
      lookAt.set(name, at)
      looks.push({ ...plainLook(cleanName(name, `Material ${String(at + 1)}`)), color: palette[at % palette.length]! })
    }
    return at
  }
  const partOf = () => {
    if (open) return open
    if (look < 0) look = lookOf("Default")
    if (parts.length >= modelCaps.nodes) return refuse("the file has more than 4,096 objects")
    open = { name: object, look, positions: [], indices: [], seen: new Map() }
    parts.push(open)
    return open
  }
  const corner = (token: string) => {
    const raw = Number(token.split("/")[0])
    const count = vertices.length / 3
    const at = raw < 0 ? count + raw : raw - 1
    if (!Number.isInteger(raw) || raw === 0 || at < 0 || at >= count)
      return refuse("a face names a vertex that is not there")
    const part = partOf()
    let local = part.seen.get(at)
    if (local === undefined) {
      local = part.positions.length / 3
      part.seen.set(at, local)
      part.positions.push(vertices[at * 3]!, vertices[at * 3 + 1]!, vertices[at * 3 + 2]!)
      total.add(1, 0)
    }
    return local
  }
  const lines = source.split(/\r?\n/)
  for (const line of lines) {
    if (line.length > modelCaps.line) return refuse("a line is longer than 8,192 characters")
    const words = line.trim().split(/\s+/)
    const head = words[0]
    if (head === "v") {
      if (vertices.length / 3 >= modelCaps.vertices) return refuse("the file has more than 3,000,000 vertices")
      const [x, y, z] = [Number(words[1]), Number(words[2]), Number(words[3])]
      if (![x, y, z].every(Number.isFinite)) return refuse("a vertex is not three finite numbers")
      vertices.push(x, y, z)
    } else if (head === "f") {
      const corners = words.slice(1)
      if (corners.length < 3 || corners.length > modelCaps.corners)
        return refuse("a face has fewer than 3 or more than 64 corners")
      const ids = corners.map(corner)
      total.add(0, ids.length - 2)
      for (let i = 2; i < ids.length; i++) open!.indices.push(ids[0]!, ids[i - 1]!, ids[i]!)
    } else if (head === "o" || head === "g") {
      object = cleanName(words.slice(1).join(" "), "Model")
      open = undefined
    } else if (head === "usemtl") {
      look = lookOf(words.slice(1).join(" "))
      open = undefined
    }
  }
  const kept: RawPart[] = parts
    .filter((part) => part.indices.length)
    .map((part) => ({
      name: part.name,
      look: part.look,
      positions: upright(Float64Array.from(part.positions), up),
      indices: Uint32Array.from(part.indices),
    }))
  const notes = /^mtllib\s/m.test(source) ? ["Material colors come from a palette; the .mtl file is not read."] : []
  return { parts: kept, looks, notes }
}
