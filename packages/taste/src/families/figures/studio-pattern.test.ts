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
    "planks",
    "tile",
    "concrete",
    "terrazzo",
    "quartz",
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
    const patch = (azimuth: number, pattern?: object) => draw(pattern, { finish: "chrome" }, sphere, azimuth)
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
    [{ kind: "wood", laying: "bond" }, "laying is for tile and planks"],
    [{ kind: "tile", laying: "diagonal" }, "laying is grid, bond or herringbone"],
  ] as const)("refuses %j with a repair", (pattern, message) => {
    expect(() => sample(pattern)).toThrow(message)
  })
})

const floor = (pattern: object, size: readonly [number, number, number], elevation = 30) =>
  rasterize(
    readStudio({
      camera: { azimuth: 30, elevation },
      studio: { materials: [{ name: "Finish", pattern }] },
      parts: [{ name: "Panel", shape: { kind: "box", size }, material: "Finish" }],
    }),
    "drag",
  ).bitmap
const plainOf = (pattern: object) => ({ ...pattern, strength: 0, bump: 0 })

function crossings({ width, height, pixels }: { width: number; height: number; pixels: Uint8ClampedArray }) {
  const light = (x: number, y: number) => pixels[(x + y * width) * 4]! + pixels[(x + y * width) * 4 + 1]!
  const count = (values: readonly number[]) => {
    const mean = values.reduce((a, b) => a + b, 0) / values.length
    let side = 0,
      turns = 0
    for (const value of values) {
      const now = value > mean + 4 ? 1 : value < mean - 4 ? -1 : side
      if (side && now !== side) turns++
      side = now
    }
    return turns
  }
  const middle = (n: number) => Math.floor(n / 2)
  const span = (n: number) => Array.from({ length: Math.floor(n / 2) }, (_, i) => i + Math.floor(n / 4))
  return Math.max(
    count(span(width).map((x) => light(x, middle(height)))),
    count(span(height).map((y) => light(middle(width), y))),
  )
}

describe("studio patterns at their real size", () => {
  it.each([400, 20])("shows plank seams and tones on a %i cm floor of 18 cm planks", (side) => {
    const planks = { kind: "planks", pitch: 18 }
    const size = [side, side, 2] as const
    expect(differences(floor(planks, size).pixels, floor(plainOf(planks), size).pixels)).toBeGreaterThan(2000)
  })

  it("keeps a linen sofa textured when each thread is smaller than a pixel", () => {
    const linen = { kind: "fabric", pitch: 0.3 }
    const sofa = [220, 90, 40] as const
    expect(differences(floor(linen, sofa).pixels, floor(plainOf(linen), sofa).pixels)).toBeGreaterThan(2000)
  })

  it("draws a 15 cm oak board as many fine grain lines, not a few broad waves", () => {
    expect(crossings(floor({ kind: "wood", pitch: 15 }, [30, 30, 1], 80))).toBeGreaterThan(16)
  })

  it.each(["bond", "herringbone"])("lays tile in %s apart from the grid", (laying) => {
    const size = [120, 120, 2] as const
    expect(
      differences(
        floor({ kind: "tile", pitch: 15, laying }, size).pixels,
        floor({ kind: "tile", pitch: 15 }, size).pixels,
      ),
    ).toBeGreaterThan(400)
  })
})
