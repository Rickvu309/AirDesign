import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const solid = (section?: object) =>
  readStudio({
    camera: { azimuth: 30, elevation: 25 },
    parts: [{ name: "Bar", material: "Steel", shape: { kind: "cylinder", radius: 30, height: 80, segments: 64 } }],
    studio: { materials: [{ name: "Steel", finish: "steel" }], ...(section ? { section } : {}) },
  })

const timed = (scene: ReturnType<typeof readStudio>) => {
  const started = performance.now()
  rasterize(scene, "print")
  return performance.now() - started
}

describe("studio section speed", () => {
  it("prints a figure cut through its widest face in at most 1.5 times its uncut time", () => {
    const whole = solid()
    const cut = solid({ toward: [1, 0, 0] })
    let plain = Infinity,
      sectioned = Infinity
    for (let round = 0; round < 2; round++) {
      plain = Math.min(plain, timed(whole))
      sectioned = Math.min(sectioned, timed(cut))
    }
    expect(sectioned / plain).toBeLessThan(1.5)
  }, 60_000)
})
