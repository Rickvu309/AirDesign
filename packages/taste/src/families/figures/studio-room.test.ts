import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"
import { BlockPropertyError } from "../../tree/index.js"

const materials = [
  { name: "Plaster", color: testTheme.colors.background, roughness: 0.9 },
  { name: "Floor", color: testTheme.colors.text2, roughness: 0.9 },
  { name: "Shade", color: testTheme.colors.background, roughness: 0.9, emission: 0.5 },
]
const box = (size: readonly number[]) => ({ kind: "box", size, bevel: 0 })
const shell = [
  { name: "Floor", material: "Floor", shape: box([400, 400, 4]), at: [0, 0, -2] },
  { name: "East wall", material: "Plaster", shape: box([10, 420, 250]), at: [205, 0, 125] },
  { name: "North wall", material: "Plaster", shape: box([420, 10, 250]), at: [0, 205, 125] },
  { name: "South wall", material: "Plaster", shape: box([420, 10, 250]), at: [0, -205, 125] },
  { name: "West wall north", material: "Plaster", shape: box([10, 145, 250]), at: [-205, 132.5, 125] },
  { name: "West wall south", material: "Plaster", shape: box([10, 145, 250]), at: [-205, -132.5, 125] },
  { name: "Sill", material: "Plaster", shape: box([10, 120, 40]), at: [-205, 0, 20] },
  { name: "Head", material: "Plaster", shape: box([10, 120, 50]), at: [-205, 0, 225] },
  { name: "Ceiling", material: "Plaster", shape: box([420, 420, 10]), at: [0, 0, 255], seen: false },
]
const plan = { azimuth: -90, elevation: 90 }
const sun = [-1, 0, 0.8]

const print = (room: unknown, parts: readonly object[] = shell) =>
  rasterize(
    readStudio({ studio: { materials, ...(room === undefined ? {} : { room }) }, camera: plan, parts }),
    "print",
  )

function floorLight({ bitmap: { pixels, width, height } }: ReturnType<typeof print>) {
  const levels: number[] = []
  for (let y = Math.round(height * 0.1); y < height * 0.9; y++)
    for (let x = Math.round(width * 0.1); x < width * 0.9; x++) {
      const i = (y * width + x) * 4
      if (pixels[i + 3]! > 0) levels.push(pixels[i]! + pixels[i + 1]! + pixels[i + 2]!)
    }
  levels.sort((a, b) => a - b)
  return {
    median: levels[Math.floor(levels.length / 2)]!,
    top: levels[Math.floor(levels.length * 0.97)]!,
    seen: levels.length,
  }
}

const refusal = (studio: object, parts: readonly object[] = shell, pins?: readonly object[]) => {
  try {
    readStudio({ studio: { materials, ...studio }, camera: plan, parts, ...(pins ? { pins } : {}) })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
  return ""
}

describe("studio room light", () => {
  it("lets the sun through the window onto the floor, under a ceiling the camera leaves out, the same each time", () => {
    const once = print({ sun })
    expect(Buffer.from(print({ sun }).bitmap.pixels).equals(Buffer.from(once.bitmap.pixels))).toBe(true)
    const lit = floorLight(once)
    const blocked = floorLight(
      print({ sun }, [
        ...shell,
        { name: "Shutter", material: "Plaster", shape: box([4, 140, 220]), at: [-215, 0, 125], seen: false },
      ]),
    )
    expect(lit.seen).toBeGreaterThan(0)
    expect(lit.top - lit.median).toBeGreaterThan(90)
    expect(blocked.top - blocked.median).toBeLessThan(40)
  }, 120_000)

  it("lights the room from a lamp when the sun and sky are gone", () => {
    const lamp = floorLight(
      print({ sky: 0 }, [
        ...shell,
        { name: "Lamp", material: "Shade", shape: { kind: "sphere", radius: 20 }, at: [0, 0, 120] },
      ]),
    )
    expect(lamp.median).toBeGreaterThan(120)
  }, 60_000)

  it("keeps a dark wood floor dark under pale walls instead of lifting it to the walls' tone", () => {
    const painted = (color: string) =>
      floorLight(
        rasterize(
          readStudio({
            studio: {
              materials: materials.map((each) => (each.name === "Floor" ? { ...each, color } : each)),
              room: { sun },
            },
            camera: plan,
            parts: shell,
          }),
          "print",
        ),
      )
    const deep = painted(testTheme.colors.negative)
    const pale = painted(testTheme.colors.background)
    expect(deep.median).toBeLessThan(pale.median * 0.6)
  }, 120_000)

  it("refuses room values with the field and the fix", () => {
    expect(refusal({ room: [1, 2] })).toMatch(/studio room is an object \{ sun, sky \}/)
    expect(refusal({ room: { sun: [0, 1, -0.2] } })).toMatch(/studio room sun .* z is above 0/)
    expect(refusal({ room: { sky: 9 } })).toMatch(/studio room sky/)
    expect(refusal({ room: { sun, glow: 1 } })).toMatch(/studio room takes sun and sky/)
    expect(refusal({})).toMatch(/Ceiling seen:false is for studio.room/)
    expect(
      refusal(
        { room: { sun } },
        shell.map((part) => (part.name === "Ceiling" ? { ...part, seen: "no" } : part)),
      ),
    ).toMatch(/Ceiling seen is true or false/)
    expect(refusal({ room: { sun } }, shell, [{ on: "Ceiling", label: "Ceiling" }])).toMatch(/Ceiling is not seen/)
  })
})

it("keeps the sunlit patch on white tiles below paper white without losing the shaded wall", () => {
  const wall = (name: string, size: number[], at: number[]) => ({ name, material: "White", shape: box(size), at })
  const {
    bitmap: { pixels },
  } = rasterize(
    readStudio({
      camera: { eye: [0, -112, 126], azimuth: -90, elevation: 6, lens: 19 },
      studio: {
        materials: [{ name: "White", color: testTheme.colors.background, pattern: { kind: "tile", pitch: 15 } }],
        room: { sun: [-1, -0.7, 0.5], sky: 1 },
      },
      parts: [
        wall("Floor", [300, 240, 4], [0, 0, -2]),
        wall("Ceiling", [300, 240, 4], [0, 0, 252]),
        wall("Front", [300, 10, 250], [0, -125, 125]),
        wall("Back", [300, 10, 250], [0, 125, 125]),
        wall("Right", [10, 240, 250], [155, 0, 125]),
        wall("Left", [10, 132, 250], [-155, 54, 125]),
        wall("Header", [10, 108, 30], [-155, -66, 235]),
        wall("Sill", [10, 108, 70], [-155, -66, 35]),
      ],
    }),
    "print",
  )
  let white = 0,
    lit = 0,
    dark = 0
  for (let i = 0; i < pixels.length; i += 4) {
    const value = (pixels[i]! + pixels[i + 1]! + pixels[i + 2]!) / 3
    if (value > 244) white++
    if (value > 218) lit++
    if (value < 128) dark++
  }
  const area = pixels.length / 4
  expect(white / area).toBeLessThan(0.01)
  expect(lit / area).toBeGreaterThan(0.1)
  expect(dark / area).toBeLessThan(0.25)
}, 60_000)
