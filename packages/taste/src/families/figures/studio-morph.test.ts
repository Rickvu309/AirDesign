import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"
import { studioBetween } from "./studio-morph.js"

const studio = { materials: [{ name: "Steel", color: testTheme.colors.accent5 }] }
const shape = { kind: "sphere", radius: 1, segments: 16 }
const parts = [
  { name: "Housing", material: "Steel", at: [0, 0, 0], shape },
  { name: "Rotor", material: "Steel", at: [0, 6, 0], shape },
]
const assembled = { studio, parts, camera: { azimuth: 170, elevation: 20 }, pose: { apart: 0 } }
const opened = {
  studio,
  parts,
  camera: { azimuth: -170, elevation: 40 },
  pose: { apart: 0, parts: [{ on: "Rotor", offset: [0, 0, 8] }] },
  highlight: "Rotor",
}
const pixels = (scene: ReturnType<typeof readStudio>) => rasterize(scene, "drag").bitmap.pixels

describe("a studio figure between two slides", () => {
  it("starts on the first slide's figure and ends on the second's", () => {
    expect(pixels(studioBetween(assembled, opened, 0))).toEqual(pixels(readStudio(assembled)))
    expect(pixels(studioBetween(assembled, opened, 1))).toEqual(pixels(readStudio(opened)))
  })

  it("turns the short way round and moves each part partway", () => {
    const half = studioBetween(assembled, opened, 0.5)
    expect(half.camera).toEqual({ azimuth: 180, elevation: 30 })
    const third = studioBetween(assembled, opened, 0.25)
    expect(third.camera.azimuth).toBeCloseTo(175, 5)
  })

  it("brings the highlight in gradually instead of all at once", () => {
    const [start, middle, end] = [0, 0.5, 1].map((t) => studioBetween(assembled, opened, t).surfaces[0]!.color[0])
    expect(middle).toBeGreaterThan(Math.min(start!, end!))
    expect(middle).toBeLessThan(Math.max(start!, end!))
  })
})
