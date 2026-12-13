import { embeddedPngLimits } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { BlockPropertyError } from "../../tree/index.js"
import { sampling } from "./studio-depth.js"
import { encoded } from "./studio-png.js"
import { rasterize } from "./studio-raster.js"
import { readStudio } from "./studio-scene.js"

const scene = (material: object, light?: readonly [number, number, number]) =>
  readStudio({
    studio: {
      materials: [{ name: "Case", ...material }],
      ...(light === undefined ? {} : { light: [...light] }),
    },
    parts: [{ name: "Shell", shape: { kind: "sphere", radius: 2 }, material: "Case" }],
  })

const pixels = (material: object) => rasterize(scene(material), "drag").bitmap.pixels

const differ = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.some((v, i) => v !== b[i])

describe("finish surfaces", () => {
  it("gives steel a machined surface and keeps an explicit grain on the old finish", () => {
    const tuned = scene({ finish: "steel" }).surfaces[0]!
    const held = scene({ finish: "steel", grain: { kind: "brushed", pitch: 0.2, strength: 0.5 } }).surfaces[0]!
    expect(tuned.roughness).toBeGreaterThan(held.roughness)
    expect(held.roughness).toBeCloseTo(0.29)
    expect(tuned.mark?.family).toBe("brush")
    expect(held.mark).toBeUndefined()
    expect(held.grain?.kind).toBe("brushed")
  })

  it("gives plastic a soft coat and rubber a denser matte, unless grain is set", () => {
    const plastic = scene({ finish: "plastic" }).surfaces[0]!
    const held = scene({ finish: "plastic", grain: { kind: "brushed", pitch: 0.3, strength: 0.2 } }).surfaces[0]!
    const rubber = scene({ finish: "rubber" }).surfaces[0]!
    expect(plastic.coat).toBeGreaterThan(0)
    expect(held.coat).toBe(0)
    expect(rubber.roughness).toBeGreaterThan(0.9)
    expect(scene({ finish: "rubber", roughness: 0.4 }).surfaces[0]!.roughness).toBe(0.4)
  })

  it("draws wood and stone when the finish names them, and leaves an explicit pattern untouched", () => {
    const wood = pixels({ finish: "wood" })
    const stone = pixels({ finish: "stone" })
    const flat = pixels({ finish: "wood", pattern: { kind: "wood", strength: 0, bump: 0 } })
    expect(differ(wood, stone)).toBe(true)
    expect(differ(wood, flat)).toBe(true)
    expect(scene({ finish: "wood", pattern: { kind: "stone" } }).surfaces[0]!.mark).toBeUndefined()
  })

  it("still draws the default surface when the light is set", () => {
    expect(scene({ finish: "aluminum" }, [-0.4, -0.8, 0.6]).surfaces[0]!.mark?.family).toBe("bead")
  })

  it("names wood and stone in the refusal", () => {
    expect(() => scene({ finish: "cloth" })).toThrow(BlockPropertyError)
    expect(() => scene({ finish: "cloth" })).toThrow(/wood, stone/)
  })

  it("prints a machined finish inside the picture budget and leaves a mirror at full size", () => {
    const steel = rasterize(scene({ finish: "steel" }), "print").bitmap
    const chrome = rasterize(scene({ finish: "chrome" }), "print").bitmap
    expect(Math.max(steel.width, steel.height)).toBeLessThanOrEqual(sampling.marked + 1)
    expect(Math.max(chrome.width, chrome.height)).toBeGreaterThan(sampling.marked + 1)
    expect(encoded(steel).length).toBeLessThanOrEqual(embeddedPngLimits.chars)
  }, 60_000)

  it("keeps the photographed light when nobody set one", () => {
    const studio = scene({ finish: "chrome" })
    expect(studio.environment.preset).toBe("softbox")
    expect(studio.shadows.occlusion).toBe(1)
    expect(studio.shadows.softness).toBe(0.4)
  })
})
