import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const sample = (pattern: unknown, material = {}, part = {}, azimuth = 40) =>
  readStudio({
    camera: { azimuth, elevation: 28 },
    studio: { materials: [{ name: "Case", pattern, ...material }] },
    parts: [{ name: "Shell", shape: { kind: "box", size: [4, 3, 2], bevel: 0.2 }, material: "Case", ...part }],
  })
const draw = (...args: Parameters<typeof sample>) => rasterize(sample(...args), "drag").bitmap.pixels
const differences = (a: Uint8ClampedArray, b: Uint8ClampedArray) =>
  a.reduce((n, v, i) => n + Number(Math.abs(v - b[i]!) > 3), 0)

describe("studio surface patterns", () => {
  it.each([
    "wood",
    "stone",
    "marble",
    "carbon",
    "knurl",
    "grille",
    "fabric",
    "leather",
    "frosted",
    "sandblasted",
    "galvanized",
  ])("gives %s its own finish, color variation and relief", (kind) => {
    const painted = draw({ kind })
    expect(differences(painted, draw({ kind, bump: 0 }))).toBeGreaterThan(100)
    expect(differences(painted, draw({ kind, strength: 0 }))).toBeGreaterThan(100)
  })

  it("keeps the weave on the part through a turn, translation and resize", () => {
    const pattern = { kind: "carbon", pitch: 0.3 }
    const start = draw(pattern)
    const turned = draw(pattern, {}, { at: [2, 0, 0], rotate: [0, 0, 50], scale: [2, 2, 2] }, 90)
    expect(differences(start, turned)).toBeLessThan(30)
  })

  it("shows a different patch of leather when the camera circles a sphere", () => {
    const sphere = { shape: { kind: "sphere", radius: 2, segments: 48 } }
    const patch = (azimuth: number, pattern?: object) => draw(pattern, { finish: "plastic" }, sphere, azimuth)
    const leather = { kind: "leather", pitch: 0.35 }
    expect(differences(patch(0), patch(90))).toBeLessThan(30)
    expect(differences(patch(0, leather), patch(90, leather))).toBeGreaterThan(10000)
  })

  it("fades subpixel relief and color back to the original brushed finish", () => {
    const steel = { finish: "steel", grain: { kind: "brushed", pitch: 0.2 } }
    const plain = draw(undefined, steel)
    expect(draw({ kind: "knurl", pitch: 0.01 }, steel).every((v, i) => v === plain[i])).toBe(true)
    expect(draw({ kind: "knurl", strength: 0, bump: 0 }, steel).every((v, i) => v === plain[i])).toBe(true)
  })

  it.each([
    [null, "pattern"],
    [{ kind: "constructor" }, "pattern kind"],
    [{ kind: "wood", pitch: 0 }, "pattern pitch"],
    [{ kind: "wood", strength: 2 }, "pattern strength"],
    [{ kind: "wood", bump: -1 }, "pattern bump"],
    [{ kind: "wood", url: "external" }, "drop url"],
  ] as const)("refuses %j with a repair", (pattern, message) => {
    expect(() => sample(pattern)).toThrow(message)
  })
})
