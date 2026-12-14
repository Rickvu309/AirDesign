import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const materials = [
  { name: "Paper", color: testTheme.colors.background2, roughness: 0.7 },
  { name: "Ink", color: testTheme.colors.text, roughness: 0.5 },
]
const ball = { kind: "sphere", radius: 0.6, segments: 16 }
const marks = [
  { name: "Core", material: "Paper", shape: { kind: "box", size: [1, 1, 1] } },
  { name: "East", material: "Paper", at: [4, 0, 0], shape: ball },
  { name: "North", material: "Paper", at: [0, 4, 0], shape: ball },
  { name: "Up", material: "Paper", at: [0, 0, 4], shape: ball },
]
const pins = marks.map(({ name }) => ({ on: name, label: name }))

function across(azimuth: number) {
  const drawn = rasterize(
    readStudio({ studio: { materials }, camera: { azimuth, elevation: 30 }, parts: marks, pins }),
    "drag",
  )
  const at = (on: string) => drawn.pins.find((pin) => pin.on === on)!.point
  const [cx, cy] = at("Core")
  return (on: string) => ({ right: at(on)[0] - cx, down: at(on)[1] - cy })
}

const cube = { kind: "box", size: [8, 8, 8] }
const can = { kind: "cylinder", radius: 4, height: 8, segments: 96 }

function leaning(
  facing: string,
  at: readonly number[],
  azimuth: number,
  elevation: number,
  more = {},
  shape: object = cube,
) {
  const print = [{ text: "L", size: 6, at, facing, material: "Ink", bold: true, ...more }]
  const card = { name: "Card", material: "Paper", shape, print }
  const { pixels, width, height } = rasterize(
    readStudio({ studio: { materials }, camera: { azimuth, elevation }, parts: [card] }),
    "drag",
  ).bitmap
  let left = width,
    right = -1,
    sum = 0,
    count = 0
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x)
      if (pixels[i + 3]! < 250 || pixels[i]! > 90) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      sum += x
      count++
    }
  expect(count).toBeGreaterThan(50)
  return sum / count - (left + right) / 2
}

describe("studio axes", () => {
  it("draws a right-handed world with z up", () => {
    const fromEast = across(0)
    expect(fromEast("North").right).toBeGreaterThan(2)
    const fromNorth = across(90)
    expect(fromNorth("East").right).toBeLessThan(-2)
    const fromWest = across(180)
    expect(fromWest("North").right).toBeLessThan(-2)
    for (const view of [fromEast, fromNorth, fromWest]) expect(view("Up").down).toBeLessThan(-2)
  })

  it("reads a print left to right from the side it faces", () => {
    expect(leaning("+x", [4, 0, 0], 0, 10)).toBeLessThan(0)
    expect(leaning("-y", [0, -4, 0], -90, 10)).toBeLessThan(0)
    expect(leaning("+z", [0, 0, 4], -90, 80)).toBeLessThan(0)
    expect(leaning("+x", [0, 0, 0], 0, 10, { wrap: "z" }, can)).toBeLessThan(0)
  })
})
