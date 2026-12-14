import { describe, expect, it } from "vitest"

import { readStudio } from "./studio-scene.js"
import { studioRead } from "./studio-checks.js"

type Part = { name: string; material: string; shape: Record<string, unknown>; at?: number[]; [key: string]: unknown }

const materials = [
  { name: "Steel", finish: "steel" },
  { name: "Glass", finish: "glass" },
  { name: "Flow", finish: "enamel" },
]

const said = (parts: readonly Part[]) => {
  const raw = { camera: { azimuth: 35, elevation: 25 }, studio: { materials }, parts }
  const read = readStudio(raw)
  return studioRead(
    read,
    read,
    parts.map(({ shape }) => String(shape.kind)),
  ).geometry.map(({ code, says }) => `${code}: ${says}`)
}

const ball = (material: string): Part => ({
  name: "Body",
  material,
  shape: { kind: "sphere", radius: 30 },
  at: [0, 0, 30],
})
const rod = (z: number): Part => ({
  name: "Rod",
  material: "Steel",
  shape: { kind: "cylinder", radius: 2, height: 30 },
  at: [0, 0, z],
})
const block = (material: string): Part => ({
  name: "Block",
  material,
  shape: { kind: "box", size: [20, 20, 20] },
  at: [0, 0, 10],
})
const arrow = (end: number): Part => ({
  name: "Push",
  material: "Flow",
  shape: {
    kind: "arrow",
    points: [
      [-40, 0, 10],
      [end, 0, 10],
    ],
    radius: 1,
  },
})

describe("studio assembly checks", () => {
  it("names a rod whose end pokes out through the body it sits in, and the move that sinks it", () => {
    for (const material of ["Steel", "Glass"]) {
      const found = said([ball(material), rod(50)])
      expect(found).toHaveLength(1)
      expect(found[0]).toMatch(
        /^figure-poking: "Rod" pokes [\d.]+ out through the surface of "Body", the part it sits in\. Move "Rod" along -z by [\d.]+, or shorten it by that much, so it ends inside "Body"(, and give "Body" a glass material so the reader still sees it)?\.$/,
      )
    }
  })

  it("stays quiet once the rod stands inside the glass body", () => {
    expect(said([ball("Glass"), rod(15)])).toEqual([])
  })

  it("stays quiet on a pin through a block and a disc sunk flat into a face", () => {
    expect(
      said([
        block("Steel"),
        {
          name: "Pin",
          material: "Steel",
          shape: { kind: "cylinder", radius: 2, height: 30 },
          at: [0, 0, 10],
          rotate: [0, 90, 0],
        },
        { name: "Badge", material: "Steel", shape: { kind: "cylinder", radius: 6, height: 2 }, at: [0, 0, 20.5] },
      ]),
    ).toEqual([])
  })

  it("names a part that hangs loose inside glass and the move that lands it", () => {
    const found = said([
      { name: "Jar", material: "Glass", shape: { kind: "sphere", radius: 20 }, at: [0, 0, 20] },
      { name: "Seed", material: "Steel", shape: { kind: "sphere", radius: 4 }, at: [0, 0, 20] },
    ])
    expect(found).toHaveLength(1)
    expect(found[0]).toMatch(
      /^figure-floating: "Seed" touches no other part and not the ground, so it floats [\d.]+ from the nearest part\. Move it by \[[-\d., ]+\] to close the gap, or add the part that holds it\.$/,
    )
  })

  it("stays quiet on a part held on a stand inside glass", () => {
    expect(
      said([
        { name: "Jar", material: "Glass", shape: { kind: "sphere", radius: 20 }, at: [0, 0, 20] },
        { name: "Stand", material: "Steel", shape: { kind: "cylinder", radius: 1.5, height: 16 }, at: [0, 0, 8] },
        { name: "Seed", material: "Steel", shape: { kind: "sphere", radius: 4 }, at: [0, 0, 20] },
      ]),
    ).toEqual([])
  })

  it("names an arrow whose head ends inside an opaque block, and the move that frees it", () => {
    const found = said([block("Steel"), arrow(0)])
    expect(found).toEqual([
      'figure-arrow-buried: The head of the arrow "Push" ends inside "Block", an opaque part, so the reader cannot see where it points. Move "Push" along -x by 10 so its head stands clear, or end its points at the surface of "Block".',
    ])
    expect(said([block("Steel"), { ...arrow(0), at: [-10, 0, 0] }])).toEqual([])
  })

  it("stays quiet on an arrow that stops short of a block or ends inside glass", () => {
    expect(said([block("Steel"), arrow(-12)])).toEqual([])
    expect(said([block("Glass"), arrow(0)])).toEqual([])
  })
})
