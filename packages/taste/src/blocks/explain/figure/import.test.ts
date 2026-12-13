import { describe, expect, it } from "vitest"
import { readStudio } from "../../../families/figures/index.js"
import { importModel, type ModelFormat, type ModelImport } from "../../../families/models/index.js"
import {
  binaryStl,
  boxMesh,
  embeddedGltf,
  glb,
  glbOf,
  gltfDocument,
  lamp,
  objText,
  ringMesh,
  textStl,
} from "../../../testing/model-files.js"

const encode = (text: string) => new TextEncoder().encode(text)

function scene(result: ModelImport) {
  if (!result.ok) throw new Error(result.reason)
  return { camera: { azimuth: 40, elevation: 25 }, studio: result.studio, parts: result.parts }
}

const drawn = (result: ModelImport) => readStudio(scene(result))

const refusal = (result: ModelImport) => (result.ok ? "imported" : result.reason)

describe("importing a model file", () => {
  it("turns a multi-part GLB into named studio parts with their materials", () => {
    const result = importModel(glb(lamp))
    const studio = drawn(result)
    expect(studio.names).toEqual(["Base", "Arm", "Shade"])
    expect(result.ok && result.studio.materials.map((m) => [m.name, m.metalness])).toEqual([
      ["Base paint", 0],
      ["Arm paint", 1],
      ["Shade paint", 0],
    ])
    expect(result.ok && Number.parseInt(String(result.studio.materials[2]!.color).slice(1), 16)).toBe(0xe6_5a_41)
  })

  it("stands a Y-up glTF upright with its longest side 100 units", () => {
    const tall = importModel(glb([{ name: "Post", mesh: boxMesh([2, 30, 4]), color: [1, 1, 1] }]))
    expect(tall.ok && tall.parts[0]!.at).toEqual([0, 0, 50])
    expect(tall.ok && tall.notes[0]).toBe("Scaled from 2 x 4 x 30 model units by 3.333 so the longest side is 100.")
  })

  it("reads an embedded .gltf the same as a .glb", () => {
    expect(importModel(embeddedGltf(lamp))).toEqual(importModel(glb(lamp)))
  })

  it("reads binary and text STL, Z up", () => {
    const ring = ringMesh(20, 5, 32, 12)
    const fromBinary = importModel(binaryStl(ring))
    const fromText = importModel(encode(textStl(ring, "Gasket ring")))
    expect(drawn(fromBinary).names).toEqual(["Model"])
    expect(drawn(fromText).names).toEqual(["Gasket ring"])
    expect(fromBinary.ok && fromBinary.parts[0]!.at).toEqual([0, 0, 10])
  })

  it("reads OBJ objects and materials as parts", () => {
    const text = objText([
      { name: "Lid", material: "red", mesh: boxMesh([10, 10, 2]) },
      { name: "Cup", material: "steel", mesh: ringMesh(4, 1, 24, 8) },
    ])
    const result = importModel(encode(text))
    expect(drawn(result).names).toEqual(["Lid", "Cup"])
    expect(result.ok && result.parts.map((p) => p.material)).toEqual(["red", "steel"])
  })

  it("fits far more triangles in a scene than a written mesh", () => {
    const ring = ringMesh(20, 5, 64, 32)
    const result = importModel(binaryStl(ring))
    const packed = JSON.stringify(scene(result)).length
    const written = JSON.stringify({
      kind: "mesh",
      vertices: Array.from({ length: ring.positions.length / 3 }, (_, i) =>
        ring.positions.slice(i * 3, i * 3 + 3).map((v) => Math.round(v * 100) / 100),
      ),
      faces: Array.from({ length: ring.indices.length / 3 }, (_, i) => ring.indices.slice(i * 3, i * 3 + 3)),
    }).length
    expect(result.ok && result.triangles).toBe(4096)
    expect(written / packed).toBeGreaterThan(3)
  })

  it("simplifies a model too large for the scene and says so", () => {
    const result = importModel(binaryStl(ringMesh(20, 5, 400, 200)))
    expect(result.ok && result.notes.at(-1)).toMatch(/^Simplified from 160,000 to [\d,]+ triangles to fit\.$/)
    expect(JSON.stringify(scene(result)).length).toBeLessThan(52_000)
    expect(drawn(result).names).toEqual(["Model"])
  })

  it("merges 300 parts into the 48 largest by material", () => {
    const parts = Array.from({ length: 300 }, (_, i) => ({
      name: `Pin ${String(i)}`,
      material: i % 3 ? "brass" : "steel",
      mesh: boxMesh([1 + (i % 7), 1, 1 + i / 100]),
    })).map((p, i) => ({
      ...p,
      mesh: { ...p.mesh, positions: p.mesh.positions.map((v, k) => v + (k % 3 === 0 ? i * 9 : 0)) },
    }))
    const result = importModel(encode(objText(parts)))
    const studio = drawn(result)
    expect(studio.names).toHaveLength(48)
    expect(studio.names.slice(-2)).toEqual(["brass parts", "steel parts"])
    expect(result.ok && result.notes).toContain("Merged the 254 smallest of 300 parts by material.")
  })
})

describe("refusing a hostile model file fast", () => {
  const { doc, binary } = gltfDocument(lamp)
  const bent = (patch: (d: typeof doc) => unknown) => glbOf(patch(structuredClone(doc)), binary)
  const cases: [string, Uint8Array, string, ModelFormat?][] = [
    ["an empty file", new Uint8Array(), "the file is empty"],
    [
      "random bytes",
      Uint8Array.from({ length: 64 }, (_, i) => (i * 37) % 251),
      "the file is not a .glb, .gltf, .stl or .obj model",
    ],
    [
      "an accessor that counts four billion",
      bent((d) => ({ ...d, accessors: d.accessors.map((a, i) => (i === 0 ? { ...a, count: 4_000_000_000 } : a)) })),
      "the file's accessor count is not a whole number from 0 to 3,000,000",
    ],
    [
      "a bufferView past the end",
      bent((d) => ({ ...d, bufferViews: d.bufferViews.map((v, i) => (i === 0 ? { ...v, byteOffset: 1e9 } : v)) })),
      `the file's bufferView offset is not a whole number from 0 to ${binary.length.toLocaleString("en")}`,
    ],
    [
      "an index past the last vertex",
      glb([{ name: "Bad", mesh: { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 7] }, color: [1, 1, 1] }]),
      "an index points past the last vertex",
    ],
    [
      "a node that is its own child",
      bent((d) => ({ ...d, nodes: d.nodes.map((n, i) => (i === 0 ? { ...n, children: [0] } : n)) })),
      "the file nests nodes deeper than 64 levels",
    ],
    ["JSON nested 100,000 deep", encode('{"asset":' + "[".repeat(100_000)), "the file nests deeper than 64 levels"],
    [
      "a NaN position",
      glb([{ name: "Bad", mesh: { positions: [0, 0, 0, NaN, 0, 0, 0, 1, 0], indices: [0, 1, 2] }, color: [1, 1, 1] }]),
      "a position is not a finite number",
    ],
    [
      "a buffer on another server",
      encode(JSON.stringify({ ...doc, buffers: [{ byteLength: 8, uri: "https://example.com/a.bin" }] })),
      "a buffer points at another file. AirDesign reads .glb or .gltf with embedded data only",
    ],
    ["an STL of zero-size triangles", binaryStl({ positions: [0, 0, 0], indices: [0, 0, 0] }), "the model has no size"],
    [
      "an STL that claims four billion triangles",
      (() => {
        const bytes = new Uint8Array(84 + 50 * 2)
        new DataView(bytes.buffer).setUint32(80, 4_000_000_000, true)
        return bytes
      })(),
      "the STL file holds no triangles",
      "stl",
    ],
    [
      "an OBJ face naming a missing vertex",
      encode("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 9"),
      "a face names a vertex that is not there",
    ],
    [
      "a buffer whose base64 padding is damaged",
      encode(
        JSON.stringify({
          asset: { version: "2.0" },
          buffers: [{ uri: "data:application/octet-stream;base64,AA=" }],
        }),
      ),
      "a buffer's base64 data is damaged",
    ],
    [
      "an OBJ line longer than 8,192 characters",
      encode(`v 0 0 0\nv 1 0 0\nv 0 1 0\nf ${"1 ".repeat(5000)}`),
      "a line is longer than 8,192 characters",
    ],
  ]
  it.each(cases)("refuses %s", (_, bytes, reason, format) => {
    const started = performance.now()
    expect(refusal(importModel(bytes, format ? { format } : {}))).toBe(reason)
    expect(performance.now() - started).toBeLessThan(2000)
  })

  it("refuses a triangle fan past the cap before expanding it", () => {
    const count = 1_000_003
    const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
    const bin = new Uint8Array(positions.byteLength + count)
    bin.set(new Uint8Array(positions.buffer))
    const file = glbOf(
      {
        asset: { version: "2.0" },
        buffers: [{ byteLength: bin.length }],
        bufferViews: [
          { buffer: 0, byteOffset: 0, byteLength: positions.byteLength },
          { buffer: 0, byteOffset: positions.byteLength, byteLength: count },
        ],
        accessors: [
          { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
          { bufferView: 1, componentType: 5121, count, type: "SCALAR" },
        ],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 6 }] }],
        nodes: [{ mesh: 0 }],
        scenes: [{ nodes: [0] }],
        scene: 0,
      },
      bin,
    )
    const started = performance.now()
    expect(refusal(importModel(file))).toBe(
      "the model has more than 1,000,000 triangles or 3,000,000 vertices. Simplify it in a 3D app first",
    )
    expect(performance.now() - started).toBeLessThan(200)
  })

  it("never throws or draws a refused scene on mutated files", () => {
    let seed = 7
    const random = () => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648
    const sources = [
      glb(lamp),
      embeddedGltf(lamp.slice(0, 1)),
      binaryStl(ringMesh(5, 1, 12, 6)),
      encode(textStl(boxMesh([1, 2, 3]), "Block")),
      encode(objText([{ name: "Lid", material: "red", mesh: boxMesh([3, 3, 1]) }])),
    ]
    const seen = { ok: 0, refused: 0 }
    for (let run = 0; run < 1500; run++) {
      const bytes = sources[run % sources.length]!.slice()
      for (let flips = 1 + Math.floor(random() * 8); flips > 0; flips--)
        bytes[Math.floor(random() * bytes.length)] = Math.floor(random() * 256)
      const result = importModel(bytes)
      if (result.ok) {
        drawn(result)
        seen.ok++
      } else seen.refused++
    }
    expect(seen.ok).toBeGreaterThan(100)
    expect(seen.refused).toBeGreaterThan(100)
  }, 30_000)
})

describe("a packed mesh in a studio scene", () => {
  const studio = (data: string) => ({
    camera: { azimuth: 40, elevation: 25 },
    studio: { materials: [{ name: "Grey", finish: "plastic" }] },
    parts: [{ name: "Thing", material: "Grey", shape: { kind: "mesh", data } }],
  })
  const said = (data: string) => {
    try {
      readStudio(studio(data))
      return "drawn"
    } catch (error) {
      return (error as Error).message
    }
  }

  it("refuses damaged data with a reason", () => {
    expect(said("AQx")).toBe("figure: Thing: a mesh's data is cut short")
    expect(said("!!!!")).toBe("figure: Thing: a mesh's data is base64 text")
    expect(said("Ag")).toBe("figure: Thing: a mesh's data is from a newer AirDesign")
  })

  it("refuses data beside written vertices", () => {
    const scene = studio("AQw")
    const part = scene.parts[0]!
    expect(() => readStudio({ ...scene, parts: [{ ...part, shape: { ...part.shape, vertices: [] } }] })).toThrow(
      "a mesh takes data, or vertices and faces, not both",
    )
  })
})
