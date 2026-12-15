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
