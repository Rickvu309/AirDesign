import { counts } from "../../tree/index.js"
import {
  Collected,
  cleanName,
  isRecord,
  type Look,
  modelCaps,
  plainLook,
  type RawModel,
  type RawPart,
  refuse,
  tooMany,
  upright,
} from "./model.js"

const gl = counts({
  magic: 0x46546c67,
  json: 0x4e4f534a,
  bin: 0x004e4942,
  header: 12,
  chunk: 8,
  word: 4,
  float: 5126,
  byte: 5121,
  short: 5123,
  int: 5125,
  triangles: 4,
  strip: 5,
  fan: 6,
  matrix: 16,
  version: 2,
})

const componentSize: Readonly<Record<number, number>> = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }
const typeWidth: Readonly<Record<string, number>> = { SCALAR: 1, VEC3: 3, VEC4: 4 }
const squeezed = ["KHR_draco_mesh_compression", "EXT_meshopt_compression", "KHR_mesh_quantization"]

const wholeOf = (value: unknown, most: number, what: string): number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= most
    ? value
    : refuse(`the file's ${what} is not a whole number from 0 to ${most.toLocaleString("en")}`)

const optionalWhole = (value: unknown, most: number, what: string) =>
  value === undefined ? undefined : wholeOf(value, most, what)

const listOf = (value: unknown, most: number, what: string): readonly unknown[] => {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > most)
    return refuse(`the file's ${what} is not a list of at most ${String(most)}`)
  return value
}

function nestingOk(text: string) {
  let depth = 0,
    quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (quoted) {
      if (c === 92) i++
      else if (c === 34) quoted = false
    } else if (c === 34) quoted = true
    else if (c === 123 || c === 91) {
      if (++depth > modelCaps.depth) refuse("the file nests deeper than 64 levels")
    } else if (c === 125 || c === 93) depth--
  }
}

function jsonOf(bytes: Uint8Array): Readonly<Record<string, unknown>> {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes)
  nestingOk(text)
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return refuse("the file's JSON could not be read")
  }
  return isRecord(parsed) ? parsed : refuse("the file's JSON is not an object")
}

const base64Data = /^data:application\/(?:octet-stream|gltf-buffer);base64,/

function bufferOf(raw: unknown, at: number, binary: Uint8Array | undefined): Uint8Array {
  if (!isRecord(raw)) return refuse("a buffer is not an object")
  if (raw.uri === undefined) {
    if (at !== 0 || binary === undefined) return refuse("a buffer has no data. Export a .glb or embedded .gltf")
    return binary
  }
  if (typeof raw.uri !== "string" || !base64Data.test(raw.uri))
    return refuse("a buffer points at another file. AirDesign reads .glb or .gltf with embedded data only")
  const text = raw.uri.slice(raw.uri.indexOf(",") + 1)
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 === 1) return refuse("a buffer's base64 data is damaged")
  let binaryText: string
  try {
    binaryText = atob(text)
  } catch {
    return refuse("a buffer's base64 data is damaged")
  }
  const out = new Uint8Array(binaryText.length)
  for (let i = 0; i < binaryText.length; i++) out[i] = binaryText.charCodeAt(i)
  return out
}

type Accessor = { view: DataView; offset: number; stride: number; count: number; type: number; width: number }

function accessorOf(doc: Readonly<Record<string, unknown>>, buffers: readonly Uint8Array[], index: unknown) {
  const accessors = listOf(doc.accessors, modelCaps.accessors, "accessors")
  const raw = accessors[wholeOf(index, accessors.length - 1, "accessor number")]
  if (!isRecord(raw)) return refuse("an accessor is not an object")
  if (raw.sparse !== undefined) return refuse("a sparse accessor is not supported. Export without sparse data")
  const type = wholeOf(raw.componentType, gl.float, "component type")
  const size = componentSize[type] ?? refuse("an accessor's component type is not supported")
  const width =
    (typeof raw.type === "string" ? typeWidth[raw.type] : undefined) ?? refuse("an accessor type is not supported")
  const count = wholeOf(raw.count, modelCaps.vertices, "accessor count")
  const views = listOf(doc.bufferViews, modelCaps.accessors, "bufferViews")
  const view = views[wholeOf(raw.bufferView, views.length - 1, "bufferView number")]
  if (!isRecord(view)) return refuse("a bufferView is not an object")
  const buffer = buffers[wholeOf(view.buffer, buffers.length - 1, "buffer number")]!
  const viewOffset = optionalWhole(view.byteOffset, buffer.length, "bufferView offset") ?? 0
  const viewLength = wholeOf(view.byteLength, buffer.length - viewOffset, "bufferView length")
  const element = size * width
  const stride = optionalWhole(view.byteStride, 252, "byte stride") ?? element
  if (stride < element) return refuse("a bufferView's stride is shorter than its element")
  const offset = optionalWhole(raw.byteOffset, viewLength, "accessor offset") ?? 0
  if (count > 0 && offset + stride * (count - 1) + element > viewLength)
    return refuse("an accessor reads past the end of its bufferView")
  return {
    view: new DataView(buffer.buffer, buffer.byteOffset + viewOffset, viewLength),
    offset,
    stride,
    count,
    type,
    width,
  } satisfies Accessor
}

function positionsOf(acc: Accessor): Float64Array {
  if (acc.type !== gl.float || acc.width !== 3) return refuse("positions are not float VEC3")
  const out = new Float64Array(acc.count * 3)
  for (let i = 0; i < acc.count; i++)
    for (let axis = 0; axis < 3; axis++) {
      const v = acc.view.getFloat32(acc.offset + i * acc.stride + axis * gl.word, true)
      if (!Number.isFinite(v)) return refuse("a position is not a finite number")
      out[i * 3 + axis] = v
    }
  return out
}

const expanded = (count: number, mode: number) =>
  mode === gl.triangles ? Math.floor(count / 3) : Math.max(0, count - 2)

function indicesOf(acc: Accessor | undefined, vertices: number, mode: number): Uint32Array {
  const count = acc?.count ?? vertices
  if (expanded(count, mode) > modelCaps.triangles) return refuse(tooMany)
  const read = (i: number) => {
    if (!acc) return i
    if (acc.width !== 1) return refuse("indices are not SCALAR")
    const at = acc.offset + i * acc.stride
    const v =
      acc.type === gl.byte
        ? acc.view.getUint8(at)
        : acc.type === gl.short
          ? acc.view.getUint16(at, true)
          : acc.type === gl.int
            ? acc.view.getUint32(at, true)
            : refuse("indices are not unsigned integers")
    return v < vertices ? v : refuse("an index points past the last vertex")
  }
  const flat = Array.from({ length: count }, (_, i) => read(i))
  if (mode === gl.triangles) return Uint32Array.from(flat.slice(0, count - (count % 3)))
  const out: number[] = []
  for (let i = 2; i < flat.length; i++)
    if (mode === gl.strip)
      out.push(...(i % 2 ? [flat[i - 1]!, flat[i - 2]!, flat[i]!] : [flat[i - 2]!, flat[i - 1]!, flat[i]!]))
    else out.push(flat[0]!, flat[i - 1]!, flat[i]!)
  return Uint32Array.from(out)
}

type Matrix = readonly number[]
const identity: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

function times(a: Matrix, b: Matrix): Matrix {
  const out: number[] = []
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let sum = 0
      for (let k = 0; k < 4; k++) sum += a[k * 4 + r]! * b[c * 4 + k]!
      out.push(sum)
    }
  return out
}

const numbers = (value: unknown, length: number, fallback: readonly number[], what: string): readonly number[] => {
  if (value === undefined) return fallback
  if (
    !Array.isArray(value) ||
    value.length !== length ||
    !value.every((v: unknown) => typeof v === "number" && Number.isFinite(v))
  )
    return refuse(`a node's ${what} is not ${String(length)} finite numbers`)
  return value as readonly number[]
}

function localOf(node: Readonly<Record<string, unknown>>): Matrix {
  if (node.matrix !== undefined) return numbers(node.matrix, gl.matrix, identity, "matrix")
  const [tx, ty, tz] = numbers(node.translation, 3, [0, 0, 0], "translation")
  const [qx, qy, qz, qw] = numbers(node.rotation, 4, [0, 0, 0, 1], "rotation")
  const [sx, sy, sz] = numbers(node.scale, 3, [1, 1, 1], "scale")
  const [x, y, z, w] = [qx!, qy!, qz!, qw!]
  return [
    (1 - 2 * (y * y + z * z)) * sx!,
    2 * (x * y + z * w) * sx!,
    2 * (x * z - y * w) * sx!,
    0,
    2 * (x * y - z * w) * sy!,
    (1 - 2 * (x * x + z * z)) * sy!,
    2 * (y * z + x * w) * sy!,
    0,
    2 * (x * z + y * w) * sz!,
    2 * (y * z - x * w) * sz!,
    (1 - 2 * (x * x + y * y)) * sz!,
    0,
    tx!,
    ty!,
    tz!,
    1,
  ]
}

const determinant = (m: Matrix) =>
  m[0]! * (m[5]! * m[10]! - m[9]! * m[6]!) -
  m[4]! * (m[1]! * m[10]! - m[9]! * m[2]!) +
  m[8]! * (m[1]! * m[6]! - m[5]! * m[2]!)

const unitOf = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback

function lookOf(raw: unknown, at: number): Look {
  const name = cleanName(isRecord(raw) ? raw.name : undefined, `Material ${String(at + 1)}`)
  if (!isRecord(raw)) return plainLook(name)
  const pbr = isRecord(raw.pbrMetallicRoughness) ? raw.pbrMetallicRoughness : {}
  const base = Array.isArray(pbr.baseColorFactor) ? (pbr.baseColorFactor as unknown[]) : []
  const glow = Array.isArray(raw.emissiveFactor) ? (raw.emissiveFactor as unknown[]) : []
  const extensions = isRecord(raw.extensions) ? raw.extensions : {}
  const transmission = isRecord(extensions.KHR_materials_transmission)
    ? unitOf(extensions.KHR_materials_transmission.transmissionFactor, 0)
    : 0
  const alpha = raw.alphaMode === "BLEND" ? unitOf(base[3], 1) : 1
  return {
    name,
    color: [unitOf(base[0], 1), unitOf(base[1], 1), unitOf(base[2], 1)],
    metalness: unitOf(pbr.metallicFactor, 1),
    roughness: unitOf(pbr.roughnessFactor, 1),
    transmission: Math.max(transmission, 1 - alpha),
    emission: Math.max(unitOf(glow[0], 0), unitOf(glow[1], 0), unitOf(glow[2], 0)),
  }
}

function glbChunks(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < gl.header + gl.chunk) return refuse("the .glb file is cut short")
  if (view.getUint32(gl.word, true) !== gl.version) return refuse("the .glb file is not glTF 2.0")
  const length = Math.min(view.getUint32(gl.chunk, true), bytes.length)
  let at = gl.header,
    json: Uint8Array | undefined,
    binary: Uint8Array | undefined
  while (at + gl.chunk <= length) {
    const size = view.getUint32(at, true),
      kind = view.getUint32(at + gl.word, true)
    const start = at + gl.chunk
    if (size > length - start) return refuse("a .glb chunk runs past the end of the file")
    const body = bytes.subarray(start, start + size)
    if (kind === gl.json && json === undefined) json = body
    else if (kind === gl.bin && binary === undefined) binary = body
    at = start + size + ((gl.word - (size % gl.word)) % gl.word)
  }
  return { json: json ?? refuse("the .glb file has no JSON chunk"), binary }
}

export const isGlb = (bytes: Uint8Array) =>
  bytes.length >= gl.word && new DataView(bytes.buffer, bytes.byteOffset, gl.word).getUint32(0, true) === gl.magic

export function readGltf(bytes: Uint8Array, up: "y" | "z"): RawModel {
  const { json, binary } = isGlb(bytes) ? glbChunks(bytes) : { json: bytes, binary: undefined }
  const doc = jsonOf(json)
  const asset = isRecord(doc.asset) ? doc.asset : {}
  if (typeof asset.version !== "string" || !asset.version.startsWith("2.")) return refuse("the file is not glTF 2.0")
  const used = listOf(doc.extensionsRequired, modelCaps.materials, "extensionsRequired")
  const missing = used.find((name) => typeof name === "string" && squeezed.includes(name))
  if (missing !== undefined) return refuse(`the file needs ${String(missing)}. Export it without mesh compression`)
  const buffers = listOf(doc.buffers, modelCaps.accessors, "buffers").map((b, i) => bufferOf(b, i, binary))
  const nodes = listOf(doc.nodes, modelCaps.nodes, "nodes")
  const meshes = listOf(doc.meshes, modelCaps.meshes, "meshes")
  const looks = listOf(doc.materials, modelCaps.materials, "materials").map(lookOf)
  const plain = looks.length
  const scenes = listOf(doc.scenes, modelCaps.nodes, "scenes")
  const chosen = scenes[optionalWhole(doc.scene, scenes.length - 1, "scene number") ?? 0]
  const children = new Set<number>()
  for (const node of nodes)
    if (isRecord(node))
      for (const child of listOf(node.children, modelCaps.nodes, "children"))
        children.add(wholeOf(child, nodes.length - 1, "child number"))
  const roots = isRecord(chosen)
    ? listOf(chosen.nodes, modelCaps.nodes, "scene nodes").map((n) => wholeOf(n, nodes.length - 1, "scene node"))
    : nodes.map((_, i) => i).filter((i) => !children.has(i))
  const parts: RawPart[] = []
  const notes: string[] = []
  const total = new Collected()
  const stack = roots.map((at) => ({ at, world: identity, depth: 0 })).reverse()
  let visits = 0,
    skipped = 0
  while (stack.length) {
    const { at, world, depth } = stack.pop()!
    if (++visits > modelCaps.nodes) return refuse("the file places more than 4,096 nodes")
    if (depth > modelCaps.depth) return refuse("the file nests nodes deeper than 64 levels")
    const node = nodes[at]
    if (!isRecord(node)) return refuse("a node is not an object")
    const placed = times(world, localOf(node))
    for (const child of [...listOf(node.children, modelCaps.nodes, "children")].reverse())
      stack.push({ at: wholeOf(child, nodes.length - 1, "child number"), world: placed, depth: depth + 1 })
    if (node.mesh === undefined) continue
    const mesh = meshes[wholeOf(node.mesh, meshes.length - 1, "mesh number")]
    if (!isRecord(mesh)) return refuse("a mesh is not an object")
    const flip = determinant(placed) < 0
    const primitives = listOf(mesh.primitives, modelCaps.primitives, "primitives")
    for (const [p, primitive] of primitives.entries()) {
      if (!isRecord(primitive) || !isRecord(primitive.attributes)) return refuse("a primitive has no attributes")
      if (isRecord(primitive.extensions) && squeezed.some((name) => name in (primitive.extensions as object)))
        return refuse("the file uses compressed meshes. Export it without Draco or meshopt compression")
      const mode = optionalWhole(primitive.mode, gl.fan, "primitive mode") ?? gl.triangles
      if (mode < gl.triangles) {
        skipped++
        continue
      }
      const position = accessorOf(doc, buffers, primitive.attributes.POSITION)
      const indexed = primitive.indices === undefined ? undefined : accessorOf(doc, buffers, primitive.indices)
      total.hold(position.count, expanded(indexed?.count ?? position.count, mode))
      const local = positionsOf(position)
      const indices = indicesOf(indexed, local.length / 3, mode)
      total.add(local.length / 3, indices.length / 3)
      const positions = new Float64Array(local.length)
      for (let i = 0; i < local.length; i += 3) {
        const [x, y, z] = [local[i]!, local[i + 1]!, local[i + 2]!]
        for (let r = 0; r < 3; r++)
          positions[i + r] = placed[r]! * x + placed[4 + r]! * y + placed[8 + r]! * z + placed[12 + r]!
      }
      if (flip)
        for (let i = 0; i < indices.length; i += 3)
          [indices[i + 1], indices[i + 2]] = [indices[i + 2]!, indices[i + 1]!]
      const look = primitive.material === undefined ? plain : wholeOf(primitive.material, plain - 1, "material number")
      const name = cleanName(node.name ?? mesh.name, `Part ${String(parts.length + 1)}`)
      parts.push({
        name: primitives.length > 1 ? cleanName(`${name} ${String(p + 1)}`, name) : name,
        look,
        positions: upright(positions, up),
        indices,
      })
    }
  }
  if (skipped) notes.push(`Left out ${String(skipped)} point or line primitives.`)
  if (doc.textures !== undefined) notes.push("Textures were left out; each material keeps its base color.")
  return { parts, looks: [...looks, plainLook("Default")], notes }
}
