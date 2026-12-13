import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"
import { readScene } from "./scene.js"
import { BlockPropertyError } from "../../tree/index.js"

const studio = { materials: [{ name: "Steel", color: testTheme.colors.accent5 }] }
const camera = { azimuth: 0, elevation: 30 }
const shape = { kind: "sphere", radius: 1, segments: 16 }
const parts = [
  { name: "Housing", material: "Steel", at: [0, 0, 0], shape },
  { name: "Rotor", material: "Steel", at: [0, 6, 0], shape, group: "Spin" },
  { name: "Fan", material: "Steel", at: [0, 10, 0], shape, group: "Spin" },
]
const groups = [{ name: "Spin" }]
const pins = parts.map(({ name }) => ({ on: name, label: name }))
const scene = (pose: object) => readStudio({ studio, camera, parts, groups, pins, pose })
const pinned = (pose: object) =>
  Object.fromEntries(rasterize(scene(pose), "drag").pins.map(({ on, point }) => [on, point] as const))

describe("per part pose", () => {
  const gap = (seen: ReturnType<typeof pinned>, from: string, to: string) =>
    [seen[to]![0] - seen[from]![0], seen[to]![1] - seen[from]![1]] as const
  const near = (seen: readonly number[], wanted: readonly number[]) =>
    seen.forEach((value, at) => expect(value).toBeCloseTo(wanted[at]!, 0))

  it("moves a named part by its offset and leaves the others where they stand", () => {
    const still = gap(pinned({ apart: 0 }), "Rotor", "Housing")
    const moved = gap(pinned({ apart: 0, parts: [{ on: "Housing", offset: [0, 0, 12] }] }), "Rotor", "Housing")
    expect(moved[1]).toBeLessThan(still[1] - 10)
    near(
      gap(pinned({ apart: 0, parts: [{ on: "Housing", offset: [0, 0, 12] }] }), "Rotor", "Fan"),
      gap(pinned({ apart: 0 }), "Rotor", "Fan"),
    )
  })

  it("moves and turns a whole group together about its centre", () => {
    const still = pinned({ apart: 0 })
    const pulled = pinned({ apart: 0, parts: [{ on: "Spin", offset: [0, 0, 12] }] })
    near(gap(pulled, "Rotor", "Fan"), gap(still, "Rotor", "Fan"))
    expect(gap(pulled, "Housing", "Rotor")[1]).toBeLessThan(gap(still, "Housing", "Rotor")[1] - 10)
    const turned = gap(pinned({ apart: 0, parts: [{ on: "Spin", turn: [0, 0, 180] }] }), "Rotor", "Fan")
    const before = gap(still, "Rotor", "Fan")
    expect(Math.abs(turned[0] + before[0])).toBeLessThan(3)
    expect(Math.abs(turned[1] + before[1])).toBeLessThan(3)
  })

  it("keeps the scene unchanged when no part is posed", () => {
    expect(rasterize(scene({ apart: 0, parts: [] }), "drag").bitmap.pixels).toEqual(
      rasterize(scene({ apart: 0 }), "drag").bitmap.pixels,
    )
  })

  it.each([
    [{ apart: 0, parts: [{ on: "Missing", offset: [0, 0, 1] }] }, /Missing/],
    [{ apart: 0, parts: [{ on: "Rotor", offset: [0, 0] }] }, /offset/],
    [{ apart: 0, parts: [{ on: "Rotor", turn: [0, 0, 720] }] }, /turn/],
    [{ apart: 0, parts: [{ on: "Rotor", spin: 3 }] }, /spin/],
    [{ apart: 0, parts: [{ on: "Rotor" }, { on: "Rotor" }] }, /twice/],
  ])("refuses a pose it cannot draw, naming the field %#", (pose, words) => {
    expect(() => scene(pose)).toThrow(BlockPropertyError)
    expect(() => scene(pose)).toThrow(words)
  })

  it("asks for studio when a technical drawing poses a part", () => {
    const technical = {
      parts: [{ name: "Base", kind: "box", tone: "lit", at: [0, 0, 0], size: [4, 4, 4] }],
      pose: { apart: 0, parts: [{ on: "Base", offset: [0, 0, 4] }] },
    }
    expect(() => readScene(technical)).toThrow(/studio/)
  })
})
