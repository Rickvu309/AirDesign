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
    "zellige",
    "fluted",
    "reeded",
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
    [{ kind: "wood", laying: "bond" }, "laying is for tile, zellige and planks"],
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

  it.each(["planks", "wood"])("shows %s on a floor seen from eye level", (kind) => {
    const standing = (pattern: object) =>
      rasterize(
        readStudio({
          camera: { eye: [0, -250, 150], azimuth: -90 },
          studio: { materials: [{ name: "Finish", pattern }] },
          parts: [{ name: "Floor", shape: { kind: "box", size: [600, 600, 2] }, material: "Finish", at: [0, 0, -1] }],
        }),
        "drag",
      ).bitmap.pixels
    const pattern = { kind, pitch: 18 }
    expect(differences(standing(pattern), standing(plainOf(pattern)))).toBeGreaterThan(2000)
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

const lightAt = ({ width, pixels }: { width: number; pixels: Uint8ClampedArray }, x: number, y: number) => {
  const at = (Math.round(x) + Math.round(y) * width) * 4
  return pixels[at]! + pixels[at + 1]! + pixels[at + 2]!
}

describe("handmade tile and patterned glass", () => {
  it("gives each zellige tile its own tone, unlike machine tile", () => {
    const spread = (kind: string) => {
      const bitmap = rasterize(
        readStudio({
          camera: { azimuth: -90, elevation: 90 },
          studio: { materials: [{ name: "Glaze", pattern: { kind, pitch: 10 } }] },
          parts: [{ name: "Wall", shape: { kind: "box", size: [100, 100, 1] }, material: "Glaze" }],
        }),
        "drag",
      ).bitmap
      const means = Array.from({ length: 64 }, (_, i) => {
        const [cx, cy] = [
          ((1 + (i % 8) + 0.5) / 10) * bitmap.width,
          ((1 + Math.floor(i / 8) + 0.5) / 10) * bitmap.height,
        ]
        let sum = 0
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) sum += lightAt(bitmap, cx + dx, cy + dy)
        return sum / 49
      })
      const mean = means.reduce((a, b) => a + b, 0) / means.length
      return Math.sqrt(means.reduce((a, b) => a + (b - mean) ** 2, 0) / means.length)
    }
    expect(spread("zellige")).toBeGreaterThan(spread("tile") * 2)
  })

  it.each(["fluted", "reeded"])("smears a sharp edge behind %s glass, where clear glass keeps it", (kind) => {
    const edge = (glass: object) => {
      const bitmap = rasterize(
        readStudio({
          camera: { azimuth: 0, elevation: 0 },
          studio: {
            materials: [
              { name: "Red", finish: "copper", metalness: 0, roughness: 0.9 },
              { name: "Blue", finish: "enamel", metalness: 0, roughness: 0.9 },
              { name: "Pane", ...glass },
            ],
          },
          parts: [
            { name: "Left", material: "Red", shape: { kind: "box", size: [2, 50, 60] }, at: [0, -25, 0] },
            { name: "Right", material: "Blue", shape: { kind: "box", size: [2, 50, 60] }, at: [0, 25, 0] },
            { name: "Screen", material: "Pane", shape: { kind: "box", size: [1, 80, 40] }, at: [30, 0, 0] },
          ],
        }),
        "drag",
      ).bitmap
      const y = Math.floor(bitmap.height / 2)
      const red = (x: number) => {
        const at = (x + y * bitmap.width) * 4
        return bitmap.pixels[at]! - bitmap.pixels[at + 2]!
      }
      const row = Array.from({ length: bitmap.width }, (_, x) => red(x))
      const top = Math.max(...row),
        low = Math.min(...row)
      return row.filter((value) => value > low + (top - low) * 0.2 && value < top - (top - low) * 0.2).length
    }
    const clear = edge({ finish: "glass" })
    expect(clear).toBeLessThan(6)
    expect(edge({ pattern: { kind, pitch: kind === "reeded" ? 1 : 2.5 } })).toBeGreaterThan(clear * 4)
  })
})

it("shows distinct vertical flutes in front of a plain wall at eye level", () => {
  const {
    bitmap: { width, height, pixels },
  } = rasterize(
    readStudio({
      camera: { eye: [0, -240, 125], azimuth: -90, elevation: 0, lens: 25 },
      studio: {
        materials: [
          { name: "Plaster", finish: "stone" },
          { name: "Pane", pattern: { kind: "fluted", pitch: 2.5 } },
        ],
        room: { sky: 2 },
      },
      parts: [
        {
          name: "Behind",
          material: "Plaster",
          shape: { kind: "box", size: [520, 10, 300], bevel: 0 },
          at: [0, 120, 150],
        },
        { name: "Screen", material: "Pane", shape: { kind: "box", size: [140, 1, 200], bevel: 0 }, at: [0, 0, 105] },
      ],
    }),
    "print",
  )
  const column = (x: number) => {
    let green = 0
    for (let y = Math.floor(height / 3); y < Math.floor(height / 3) + 100; y++)
      green += pixels[(y * width + x) * 4 + 1]!
    return green / 100
  }
  const pitch = (width * 25 * 2.5) / (36 * 239.5)
  let visible = 0
  for (let k = -20; k < 20; k++) {
    const x = width / 2 + k * pitch
    const band = Array.from({ length: Math.floor(pitch) }, (_, i) => column(Math.round(x) + i))
    if (Math.max(...band) - Math.min(...band) > 13) visible++
  }
  expect(visible).toBeGreaterThan(34)
}, 60_000)
