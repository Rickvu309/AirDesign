import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { BlockPropertyError } from "../../tree/index.js"
import { type Point, project, viewOf } from "./camera.js"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const materials = [
  { name: "Body", color: testTheme.colors.background2, roughness: 1 },
  { name: "Flow", color: testTheme.colors.accent1, roughness: 1, emission: 1 },
]
const camera = { azimuth: 30, elevation: 30 }
const box = (name: string, at: Point) => ({ name, material: "Body", shape: { kind: "box", size: [12, 12, 12] }, at })
const tanks = [box("Tank", [-40, 0, 0]), box("Pump", [0, 0, 20]), box("Tap", [40, 0, 0])]
const scene = (arrow: Record<string, unknown>, more: Record<string, unknown> = {}) => ({
  studio: { materials },
  camera,
  parts: [...tanks, { name: "Water", material: "Flow", shape: { kind: "arrow", ...arrow }, ...more }],
})

const colourAt = (drawn: ReturnType<typeof rasterize>, point: Point) => {
  const { width, pixels } = drawn.bitmap
  const scale = width / (drawn.high[0] - drawn.low[0])
  const [sx, sy] = project(point, viewOf(camera))
  const i = (Math.floor((sy - drawn.low[1]) * scale) * width + Math.floor((sx - drawn.low[0]) * scale)) * 4
  return [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!]
}
const blue = ([red, green, blue]: readonly number[]) => blue! > red! + 60 && blue! > green! + 60

const refusal = (arrow: Record<string, unknown>, more: Record<string, unknown> = {}) => {
  try {
    readStudio(scene(arrow, more))
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
  return "accepted"
}

describe("an arrow that runs through parts", () => {
  it("passes in front of each named part in order, so the flow shows over every part", { timeout: 60_000 }, () => {
    const drawn = rasterize(readStudio(scene({ through: ["Tank", "Pump", "Tap"] })), "view")
    for (const part of tanks.slice(0, 2)) expect(blue(colourAt(drawn, part.at))).toBe(true)
    expect(blue(colourAt(drawn, [37, 0, 1.5]))).toBe(true)
    expect(blue(colourAt(drawn, [0, 0, -10]))).toBe(false)
  })

  it("starts or ends at a point given as [x, y, z]", { timeout: 60_000 }, () => {
    const drawn = rasterize(readStudio(scene({ through: [[-40, 0, 40], "Pump", "Tap"] })), "view")
    expect(blue(colourAt(drawn, [-30, 0, 35]))).toBe(true)
    expect(blue(colourAt(drawn, [-40, 0, 0]))).toBe(false)
  })

  it("keeps a radius the agent gives and sizes one it leaves out to the route", { timeout: 60_000 }, () => {
    const across = (arrow: Record<string, unknown>) => {
      const drawn = rasterize(readStudio(scene(arrow)), "view")
      const { width, height, pixels } = drawn.bitmap
      let most = 0
      for (let x = 0; x < width; x++) {
        let run = 0
        for (let y = 0; y < height; y++) {
          const i = (y * width + x) * 4
          run = blue([pixels[i]!, pixels[i + 1]!, pixels[i + 2]!]) ? run + 1 : 0
          most = Math.max(most, run)
        }
      }
      return most / (width / (drawn.high[0] - drawn.low[0]))
    }
    const thin = across({ through: ["Tank", "Pump", "Tap"], radius: 0.4, head: 4 })
    const plain = across({ through: ["Tank", "Pump", "Tap"] })
    expect(plain).toBeGreaterThan(thin * 2)
  })

  it("rises over a part that stands between the route and the camera", { timeout: 60_000 }, () => {
    const wall = {
      name: "Wall",
      material: "Body",
      shape: { kind: "box", size: [14, 14, 14] },
      at: [18.75, 10.83, 12.5],
    }
    const drawn = rasterize(
      readStudio({
        ...scene({ through: ["Tank", "Tap"] }),
        parts: [...tanks, wall, scene({ through: ["Tank", "Tap"] }).parts[3]!],
      }),
      "view",
    )
    expect(blue(colourAt(drawn, [0, 0, 0]))).toBe(true)
  })

  it("rides over the face a section cuts, and the section never cuts the arrow", { timeout: 60_000 }, () => {
    const drawn = rasterize(
      readStudio({
        ...scene({ through: ["Tank", "Tap"] }),
        studio: { materials, section: { at: [0, 0, 0], toward: [0, 0, 1] } },
      }),
      "view",
    )
    expect(blue(colourAt(drawn, [-30, 0, -3]))).toBe(true)
    expect(blue(colourAt(drawn, [0, 0, -3]))).toBe(true)
    const cut = { section: { at: [0, 0, 0], toward: [0, 0, 1] } }
    expect(() => readStudio({ ...scene({ through: ["Tank", "Pump"] }), studio: { materials, ...cut } })).toThrow(
      /"Pump", which the section removes: list it in section whole, or name a part that shows/,
    )
  })

  it("refuses a route it cannot draw, naming the field and the fix", () => {
    expect(refusal({ through: ["Tank", "Pmp"] })).toMatch(/"Pmp" names no part\. Use a name from parts/)
    expect(refusal({ through: ["Tank"] })).toMatch(/through as a list of 2 to 32 part names or \[x, y, z\] points/)
    expect(refusal({ through: ["Tank", "Tank"] })).toMatch(
      /all sit at one spot on the slide: name parts in different places/,
    )
    expect(
      refusal({
        through: ["Tank", "Tap"],
        points: [
          [0, 0, 0],
          [1, 0, 0],
        ],
      }),
    ).toMatch(/through, points or arc/)
    expect(refusal({ through: ["Tank", "Tap"] }, { at: [0, 0, 5] })).toMatch(/takes no at: remove at/)
  })
})
