type Mesh = { positions: number[]; indices: number[] }

export function boxMesh([w, d, h]: readonly number[]): Mesh {
  const positions: number[] = []
  for (const z of [0, h!]) for (const y of [0, d!]) for (const x of [0, w!]) positions.push(x, y, z)
  const quads = [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 4, 6, 2],
    [1, 3, 7, 5],
  ]
  return { positions, indices: quads.flatMap(([a, b, c, e]) => [a!, b!, c!, a!, c!, e!]) }
}

export function ringMesh(radius: number, tube: number, around: number, across: number): Mesh {
  const positions: number[] = []
  const indices: number[] = []
  for (let i = 0; i < around; i++)
    for (let j = 0; j < across; j++) {
      const u = (2 * Math.PI * i) / around,
        v = (2 * Math.PI * j) / across
      const r = radius + tube * Math.cos(v)
      positions.push(r * Math.cos(u), r * Math.sin(u), tube * Math.sin(v))
      const a = i * across + j,
        b = ((i + 1) % around) * across + j,
        c = ((i + 1) % around) * across + ((j + 1) % across),
        e = i * across + ((j + 1) % across)
      indices.push(a, b, c, a, c, e)
    }
  return { positions, indices }
}

export function binaryStl(mesh: Mesh): Uint8Array {
  const count = mesh.indices.length / 3
  const bytes = new Uint8Array(84 + 50 * count)
  const view = new DataView(bytes.buffer)
  view.setUint32(80, count, true)
  for (let t = 0; t < count; t++)
    for (let k = 0; k < 3; k++)
      for (let axis = 0; axis < 3; axis++)
        view.setFloat32(
          84 + t * 50 + 12 + k * 12 + axis * 4,
          mesh.positions[mesh.indices[t * 3 + k]! * 3 + axis]!,
          true,
        )
  return bytes
}

export function textStl(mesh: Mesh, name: string): string {
  const lines = [`solid ${name}`]
  for (let t = 0; t < mesh.indices.length; t += 3) {
    lines.push(" facet normal 0 0 0", "  outer loop")
    for (let k = 0; k < 3; k++) {
      const at = mesh.indices[t + k]! * 3
      lines.push(
        `   vertex ${String(mesh.positions[at])} ${String(mesh.positions[at + 1])} ${String(mesh.positions[at + 2])}`,
      )
    }
    lines.push("  endloop", " endfacet")
  }
  return [...lines, `endsolid ${name}`].join("\n")
}

export function objText(parts: readonly { name: string; material: string; mesh: Mesh }[]): string {
  const lines = ["# made by the AirDesign import test"]
  let base = 1
  for (const { name, material, mesh } of parts) {
    lines.push(`o ${name}`, `usemtl ${material}`)
    for (let i = 0; i < mesh.positions.length; i += 3)
      lines.push(`v ${String(mesh.positions[i])} ${String(mesh.positions[i + 1])} ${String(mesh.positions[i + 2])}`)
    for (let t = 0; t < mesh.indices.length; t += 3)
      lines.push(
        `f ${String(mesh.indices[t]! + base)} ${String(mesh.indices[t + 1]! + base)} ${String(mesh.indices[t + 2]! + base)}`,
      )
    base += mesh.positions.length / 3
  }
  return lines.join("\n")
}

export type GltfPart = {
  readonly name: string
  readonly mesh: Mesh
  readonly color: readonly number[]
  readonly metallic?: number
  readonly roughness?: number
  readonly translation?: readonly number[]
  readonly scale?: readonly number[]
  readonly parent?: number
}

export function gltfDocument(parts: readonly GltfPart[]) {
  const chunks: Uint8Array[] = []
  let offset = 0
  const views: Record<string, unknown>[] = []
  const accessors: Record<string, unknown>[] = []
  const add = (bytes: Uint8Array) => {
    chunks.push(bytes)
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length })
    offset += bytes.length
    const pad = (4 - (offset % 4)) % 4
    if (pad) {
      chunks.push(new Uint8Array(pad))
      offset += pad
    }
    return views.length - 1
  }
  const meshes = parts.map((part, at) => {
    const pos = new Float32Array(part.mesh.positions)
    const idx = new Uint32Array(part.mesh.indices)
    const low = [0, 1, 2].map((a) => Math.min(...part.mesh.positions.filter((_, i) => i % 3 === a)))
    const high = [0, 1, 2].map((a) => Math.max(...part.mesh.positions.filter((_, i) => i % 3 === a)))
    accessors.push({
      bufferView: add(new Uint8Array(pos.buffer)),
      componentType: 5126,
      count: pos.length / 3,
      type: "VEC3",
      min: low,
      max: high,
    })
    accessors.push({
      bufferView: add(new Uint8Array(idx.buffer)),
      componentType: 5125,
      count: idx.length,
      type: "SCALAR",
    })
    return {
      name: part.name + " mesh",
      primitives: [{ attributes: { POSITION: at * 2 }, indices: at * 2 + 1, material: at }],
    }
  })
  const binary = new Uint8Array(offset)
  let at = 0
  for (const chunk of chunks) {
    binary.set(chunk, at)
    at += chunk.length
  }
  const nodes = parts.map((part, i) => ({
    name: part.name,
    mesh: i,
    ...(part.translation ? { translation: part.translation } : {}),
    ...(part.scale ? { scale: part.scale } : {}),
    children: parts.flatMap((p, j) => (p.parent === i ? [j] : [])),
  }))
  const doc = {
    asset: { version: "2.0", generator: "AirDesign import test" },
    scene: 0,
    scenes: [{ nodes: parts.flatMap((p, i) => (p.parent === undefined ? [i] : [])) }],
    nodes,
    meshes,
    materials: parts.map((p) => ({
      name: p.name + " paint",
      pbrMetallicRoughness: {
        baseColorFactor: [...p.color, 1],
        metallicFactor: p.metallic ?? 0,
        roughnessFactor: p.roughness ?? 0.5,
      },
    })),
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: binary.length }],
  }
  return { doc, binary }
}

export function glb(parts: readonly GltfPart[]): Uint8Array {
  const { doc, binary } = gltfDocument(parts)
  return glbOf(doc, binary)
}

export function glbOf(doc: unknown, binary: Uint8Array): Uint8Array {
  let json = new TextEncoder().encode(JSON.stringify(doc))
  const jsonPad = (4 - (json.length % 4)) % 4
  json = Uint8Array.from([...json, ...Array.from({ length: jsonPad }, () => 0x20)])
  const total = 12 + 8 + json.length + 8 + binary.length
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, total, true)
  view.setUint32(12, json.length, true)
  view.setUint32(16, 0x4e4f534a, true)
  out.set(json, 20)
  view.setUint32(20 + json.length, binary.length, true)
  view.setUint32(24 + json.length, 0x004e4942, true)
  out.set(binary, 28 + json.length)
  return out
}

export function embeddedGltf(parts: readonly GltfPart[]): Uint8Array {
  const { doc, binary } = gltfDocument(parts)
  let text = ""
  for (const byte of binary) text += String.fromCharCode(byte)
  const uri = "data:application/octet-stream;base64," + btoa(text)
  return new TextEncoder().encode(JSON.stringify({ ...doc, buffers: [{ byteLength: binary.length, uri }] }))
}

export const lamp: readonly GltfPart[] = [
  { name: "Base", mesh: ringMesh(12, 3, 48, 16), color: [0.02, 0.02, 0.025], roughness: 0.6 },
  {
    name: "Arm",
    mesh: boxMesh([2, 2, 40]),
    color: [0.9, 0.9, 0.92],
    metallic: 1,
    roughness: 0.2,
    translation: [-1, -1, 2],
  },
  { name: "Shade", mesh: ringMesh(8, 4, 40, 12), color: [0.8, 0.1, 0.05], translation: [0, 0, 40], parent: 1 },
]
