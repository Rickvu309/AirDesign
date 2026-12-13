import { counts } from "../../tree/index.js"
import { Collected, cleanName, modelCaps, plainLook, type RawModel, refuse, upright } from "./model.js"

const stl = counts({ header: 80, count: 84, facet: 50, normal: 12, corner: 12, word: 4 })

export const isBinaryStl = (bytes: Uint8Array) =>
  bytes.length >= stl.count &&
  stl.count + stl.facet * new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(stl.header, true) ===
    bytes.length

export const isTextStl = (text: string) => /^\s*solid\b/.test(text) && /\bfacet\b/.test(text.slice(0, 4096))

function finite(v: number) {
  return Number.isFinite(v) ? v : refuse("a vertex is not a finite number")
}

function binary(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint32(stl.header, true)
  new Collected().add(count * 3, count)
  const positions = new Float64Array(count * 9)
  for (let t = 0; t < count; t++)
    for (let k = 0; k < 9; k++)
      positions[t * 9 + k] = finite(view.getFloat32(stl.count + t * stl.facet + stl.normal + k * stl.word, true))
  return positions
}

function text(source: string) {
  const values: number[] = []
  const total = new Collected()
  const vertex = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g
  for (let found = vertex.exec(source); found; found = vertex.exec(source)) {
    if (values.length % 9 === 0) total.add(3, 1)
    values.push(finite(Number(found[1])), finite(Number(found[2])), finite(Number(found[3])))
  }
  return Float64Array.from(values.slice(0, values.length - (values.length % 9)))
}

export function readStl(bytes: Uint8Array, up: "y" | "z", source?: string): RawModel {
  const positions = source === undefined ? binary(bytes) : text(source)
  if (positions.length === 0) return refuse("the STL file holds no triangles")
  const indices = new Uint32Array(positions.length / 3).map((_, i) => i)
  const name = source === undefined ? "Model" : cleanName(/^\s*solid[ \t]+([^\r\n]*)/.exec(source)?.[1], "Model")
  return {
    parts: [{ name: name.slice(0, modelCaps.nameLength), look: 0, positions: upright(positions, up), indices }],
    looks: [plainLook("Plastic")],
    notes: [],
  }
}
