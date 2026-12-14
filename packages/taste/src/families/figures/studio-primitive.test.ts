import { describe, expect, it } from "vitest"

import { figureCaps } from "./facts.js"
import { studioFrame } from "./studio-frame.js"
import { readStudio, stride } from "./studio-scene.js"
import { studioRead } from "./studio-checks.js"

type Part = { name: string; material: string; shape: Record<string, unknown>; at?: number[]; [key: string]: unknown }

const materials = [
  { name: "Body", finish: "plastic" },
  { name: "Dark", finish: "rubber" },
]

const scene = (parts: readonly Part[], pins: readonly string[]) => ({
  camera: { azimuth: 35, elevation: 25 },
  studio: { materials },
  parts,
  pins: pins.map((on) => ({ on, label: on })),
})

const said = (raw: ReturnType<typeof scene>) => {
  const read = readStudio(raw)
  return studioRead(
    read,
    read,
    raw.parts.map(({ shape }) => String(shape.kind)),
    raw.parts,
  ).geometry.map(({ code, says }) => `${code}: ${says}`)
}

const boundsOf = (raw: ReturnType<typeof scene>, name: string) => {
  const read = readStudio(raw)
  const { world } = studioFrame(read.camera)
  const at = read.names.indexOf(name)
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  for (let t = 0; t < read.faces.length; t += stride) {
    if (read.faces[t + 18]! % (figureCaps.parts + 1) !== at) continue
    for (const c of [0, 6, 12]) {
      const point = world([read.faces[t + c]!, read.faces[t + c + 1]!, read.faces[t + c + 2]!])
      for (let axis = 0; axis < 3; axis++) {
        box[axis] = Math.min(box[axis]!, point[axis]!)
        box[axis + 3] = Math.max(box[axis + 3]!, point[axis]!)
      }
    }
  }
  return box.map((value) => Math.round(value) + 0)
}

const bin: Part = {
  name: "Dust bin",
  material: "Body",
  shape: { kind: "cylinder", radius: 30, height: 80 },
  at: [0, 0, 40],
}
const motor: Part = { name: "Motor", material: "Dark", shape: { kind: "box", size: [40, 36, 30] }, at: [0, 0, 95] }
const nozzle: Part = {
  name: "Nozzle",
  material: "Dark",
  shape: { kind: "cylinder", radius: 8, height: 40 },
  at: [0, 50, 20],
  rotate: [90, 0, 0],
}
const blocky = [bin, motor, nozzle]

const swapped = (parts: readonly Part[], found: string) => {
  const [, name, shape, turn] =
    /Trace the side outline of "(.+?)" .+?set its shape to (\{.+?\})( with rotate:\[[\d,]+\])?, then/.exec(found)!
  const json = shape!.replace(/(\w+):/g, '"$1":')
  return parts.map((part) =>
    part.name === name
      ? {
          ...part,
          shape: JSON.parse(json) as Record<string, unknown>,
          ...(turn ? { rotate: JSON.parse(turn.slice(" with rotate:".length)) as number[] } : {}),
        }
      : part,
  )
}

describe("the figure-primitive finding", () => {
  it("names the largest labelled parts when they are all plain blocks and gives a lathe for the largest", () => {
    const found = said(scene(blocky, ["Dust bin", "Motor", "Nozzle"]))
    expect(found).toEqual([
      'figure-primitive: The largest labelled parts, "Dust bin", "Motor" and "Nozzle", are plain boxes, cylinders or spheres, so the figure reads as blocks, not the real thing. Trace the side outline of "Dust bin" in 6 to 10 points instead: set its shape to {kind:"lathe",profile:[[-40,0],[-40,24],[-24,30],[12,30],[32,21],[40,15],[40,0]],segments:48}, then move the points to the real outline.',
    ])
  })

  it("is quiet once the agent follows it, and the lathe fills the cylinder's place", () => {
    const raw = scene(blocky, ["Dust bin", "Motor", "Nozzle"])
    const after = scene(swapped(blocky, said(raw)[0]!), ["Dust bin", "Motor", "Nozzle"])
    expect(said(after)).toEqual([])
    expect(boundsOf(raw, "Dust bin")).toEqual([-30, -30, 0, 30, 30, 80])
    expect(boundsOf(after, "Dust bin")).toEqual(boundsOf(raw, "Dust bin"))
  })

  it("traces a box's side outline in the plane of its two long sides", () => {
    const body: Part = { name: "Body", material: "Body", shape: { kind: "box", size: [80, 30, 60] }, at: [0, 0, 30] }
    const raw = scene([body, { ...motor, at: [0, 0, 75] }, { ...nozzle, at: [50, 0, 8] }], ["Body", "Motor", "Nozzle"])
    const [found] = said(raw)
    expect(found).toContain(
      'Trace the side outline of "Body" in 6 to 10 points instead: set its shape to {kind:"extrude",outline:[[-40,-30],[40,-30],[40,6],[24,30],[-16,30],[-40,12]],height:30} with rotate:[90,0,0], then',
    )
    const after = scene(swapped(raw.parts, found!), ["Body", "Motor", "Nozzle"])
    expect(said(after)).toEqual([])
    expect(boundsOf(raw, "Body")).toEqual([-40, -15, 0, 40, 15, 60])
    expect(boundsOf(after, "Body")).toEqual(boundsOf(raw, "Body"))
  })

  it("stays quiet on honest forms", () => {
    const board: Part = {
      name: "Board",
      material: "Dark",
      shape: { kind: "box", size: [80, 50, 1.6] },
      at: [0, 0, 0.8],
    }
    const chip: Part = { name: "Chip", material: "Dark", shape: { kind: "box", size: [12, 12, 2] }, at: [0, 0, 2.6] }
    const port: Part = { name: "Port", material: "Body", shape: { kind: "box", size: [16, 6, 6] }, at: [30, 0, 4.6] }
    expect(said(scene([board, chip, port], ["Board", "Chip", "Port"])), "a circuit board").toEqual([])
    const layer = (name: string, z: number, h: number): Part => ({
      name,
      material: "Body",
      shape: { kind: "box", size: [120, 60, h] },
      at: [0, 0, z],
    })
    const skin = [layer("Fat", 15, 30), layer("Dermis", 40, 20), layer("Epidermis", 52, 4)]
    expect(said(scene(skin, ["Fat", "Dermis", "Epidermis"])), "stacked layers").toEqual([])
    const ring: Part = { ...bin, shape: { kind: "cylinder", radius: 30, bore: 26, height: 80 } }
    expect(said(scene([ring, motor, nozzle], ["Dust bin", "Motor", "Nozzle"])), "a bored shell").toEqual([])
    const lathe: Part = {
      ...bin,
      shape: {
        kind: "lathe",
        profile: [
          [0, 0],
          [0, 30],
          [80, 24],
          [80, 0],
        ],
      },
      at: [0, 0, 0],
    }
    expect(said(scene([lathe, motor, nozzle], ["Dust bin", "Motor", "Nozzle"])), "a traced body").toEqual([])
    expect(said(scene(blocky, ["Dust bin", "Motor"])), "two pins").toEqual([])
    const many = Array.from({ length: 30 }, (_, at): Part => ({
      name: `Rib ${String(at + 1)}`,
      material: "Dark",
      shape: { kind: "box", size: [2, 2, 2] },
      at: [-60 + at * 4, 0, 1],
    }))
    expect(said(scene([...blocky, ...many], ["Dust bin", "Motor", "Nozzle"])), "thirty parts").toEqual([])
  })
})
