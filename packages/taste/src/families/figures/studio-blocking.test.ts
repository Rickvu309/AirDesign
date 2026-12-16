import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { studioRead } from "./studio-checks.js"

const materials = [
  { name: "Plaster", finish: "stone" },
  { name: "Leaf", finish: "plastic" },
]
const box = (size: readonly number[]) => ({ kind: "box", size, bevel: 0 })
const room = [
  { name: "Floor", material: "Plaster", shape: box([500, 400, 4]), at: [0, 0, -2] },
  { name: "Back wall", material: "Plaster", shape: box([500, 10, 270]), at: [0, 205, 135] },
  { name: "Sofa", material: "Plaster", shape: { kind: "sofa" }, at: [0, 150, 0] },
]
const blocked = (plantAt: readonly number[]) => {
  const parts = [...room, { name: "Fig", material: "Leaf", shape: { kind: "plant" }, at: plantAt }]
  const scene = readStudio({
    studio: { materials },
    camera: { eye: [0, -180, 140], azimuth: -90, elevation: 8 },
    parts,
  })
  const kinds = parts.map(({ shape }) => ("kind" in shape ? shape.kind : ""))
  return studioRead(scene, scene, kinds).geometry.filter(({ code }) => code === "figure-view-blocked")
}

describe("a plant in front of the camera", () => {
  it("says the plant fills the view and how to clear it", () => {
    const found = blocked([0, -110, 0])
    expect(found).toHaveLength(1)
    expect(found[0]!.says).toMatch(
      /^"Fig" fills \d+% of this view.+Move "Fig" to a corner or wall the camera does not face/,
    )
  })

  it("says nothing of a plant standing in a corner", () => {
    expect(blocked([-220, 170, 0])).toEqual([])
  })
})

it("points the eye back into a room when the frame shows only a wall", () => {
  const parts = [
    ...room,
    { name: "Front wall", material: "Plaster", shape: box([500, 10, 270]), at: [0, -205, 135] },
    { name: "Side wall", material: "Plaster", shape: box([10, 400, 270]), at: [-255, 0, 135] },
  ]
  const warnings = (azimuth: number, y = -100) => {
    const scene = readStudio({
      studio: { materials, room: { sky: 1 } },
      camera: { eye: [-160, y, 140], azimuth, elevation: 4, lens: 22 },
      parts,
    })
    return studioRead(
      scene,
      scene,
      parts.map((p) => p.shape.kind),
    ).geometry.filter((p) => p.code === "figure-view-blocked")
  }
  expect(warnings(0)[0]?.says).toMatch(/"Side wall" fills 100%.+azimuth.+-90.+\+y/)
  expect(warnings(0, -175)[0]?.says).toMatch(/"Front wall".+"Side wall".+azimuth/)
  expect(warnings(-90)).toEqual([])
})

it("warns when the eye frames only the window and two pieces of wall", () => {
  const parts = [
    ...room,
    { name: "Front", material: "Plaster", shape: box([500, 10, 270]), at: [0, -205, 135] },
    { name: "Sill", material: "Plaster", shape: box([10, 400, 130]), at: [-255, 0, 65] },
    {
      name: "Window",
      material: "Plaster",
      shape: { kind: "window", width: 160, height: 120 },
      at: [-255, -120, 130],
      rotate: [0, 0, 90],
    },
  ]
  const scene = readStudio({
    studio: { materials, room: { sky: 1 } },
    camera: { eye: [-160, -175, 140], azimuth: 0, lens: 29 },
    parts,
  })
  const problems = studioRead(
    scene,
    scene,
    parts.map((p) => p.shape.kind),
  ).geometry
  expect(problems.find((p) => p.code === "figure-view-blocked")?.says).toMatch(/Window.+azimuth/)
})
