import { describe, expect, it, vi } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const lit = vi.hoisted(() => ({ pixels: 0 }))

vi.mock(import("./studio-light.js"), async (original) => {
  const real = await original()
  return {
    ...real,
    lighting: (environment) => {
      const illuminate = real.lighting(environment)
      return (out, x, y, z, roughness, visible) => {
        if (roughness < 1) lit.pixels++
        illuminate(out, x, y, z, roughness, visible)
      }
    },
  }
})

const solid = (section?: object) =>
  readStudio({
    camera: { azimuth: 30, elevation: 25 },
    parts: [{ name: "Bar", material: "Steel", shape: { kind: "cylinder", radius: 30, height: 80, segments: 64 } }],
    studio: { materials: [{ name: "Steel", finish: "steel" }], ...(section ? { section } : {}) },
  })

const litShare = (scene: ReturnType<typeof readStudio>) => {
  lit.pixels = 0
  const { pixels } = rasterize(scene, "print").bitmap
  let drawn = 0
  for (let alpha = 3; alpha < pixels.length; alpha += 4) if (pixels[alpha]) drawn++
  return lit.pixels / drawn
}

describe("studio section speed", () => {
  it("lights about one pixel in four, whether a figure is whole or cut through its widest face", () => {
    for (const figure of [solid(), solid({ toward: [1, 0, 0] })]) {
      const share = litShare(figure)
      expect(share).toBeGreaterThan(0.2)
      expect(share).toBeLessThan(0.3)
    }
  }, 60_000)
})
