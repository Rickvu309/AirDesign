import { describe, expect, it } from "vitest"
import { testTheme } from "@airdesign/doom/testing"
import { BlockPropertyError } from "../../tree/index.js"
import { rasterize } from "./studio-raster.js"
import { readStudio } from "./studio-scene.js"

const sample = (options: object) =>
  readStudio({
    studio: { materials: [{ name: "Case", ...options }] },
    parts: [{ name: "Shell", shape: { kind: "sphere", radius: 2 }, material: "Case" }],
  })

describe("product finishes", () => {
  it("gives a usable finish with no manual color or gloss", () => {
    const copper = sample({ finish: "copper" }).surfaces[0]!
    const rubber = sample({ finish: "rubber" }).surfaces[0]!
    expect(copper.color[0]).toBeGreaterThan(copper.color[2])
    expect(copper.metalness).toBeGreaterThan(rubber.metalness)
    expect(copper.roughness).toBeLessThan(rubber.roughness)
  })
  it("uses raw overrides including zero", () => {
    const custom = { color: testTheme.colors.accent1, roughness: 0, metalness: 0, coat: 0, emission: 0 }
    expect(sample({ finish: "enamel", ...custom }).surfaces).toEqual(sample(custom).surfaces)
  })
  it("adds a visible reflection over a matte surface", () => {
    const draw = (coat: number) => rasterize(sample({ finish: "rubber", coat }), "drag").bitmap.pixels
    const bare = draw(0),
      polished = draw(1)
    expect(polished.some((x, i) => i % 4 !== 3 && x > bare[i]! + 10)).toBe(true)
  })
  it("renders distinct grain directions and smooths out subpixel lines", () => {
    const pixels = (grain?: object) => rasterize(sample({ finish: "steel", grain }), "drag").bitmap.pixels
    const smooth = pixels({ kind: "turned", pitch: 0.12, strength: 0 })
    expect(pixels({ kind: "turned", pitch: 0.01 }).every((v, i) => v === smooth[i])).toBe(true)
    const brushed = pixels({ kind: "brushed", pitch: 0.12 })
    const turned = pixels({ kind: "turned", pitch: 0.12 })
    expect(brushed.some((v, i) => v !== smooth[i])).toBe(true)
    expect(turned.some((v, i) => v !== brushed[i])).toBe(true)
    expect(pixels().some((v, i) => v !== smooth[i])).toBe(true)
  })
  it.each([
    { finish: "steel", grain: { kind: "brushed", pitch: 0 } },
    { finish: "steel", grain: { kind: "turned", pitch: 1, strength: 2 } },
    { finish: "steel", grain: { kind: "garbage", pitch: 1 } },
    { finish: "constructor" },
    { finish: "steel", coat: -1 },
    { finish: "copper", coat: 1.1 },
    { finish: "steel", color: null },
    { finish: "chrome", roughness: null },
    {},
  ])("refuses an invalid material %#", (options) => {
    expect(() => sample(options)).toThrow(BlockPropertyError)
  })
})
