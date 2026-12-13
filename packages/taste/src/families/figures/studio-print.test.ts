import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { BlockPropertyError } from "../../tree/index.js"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const top = { azimuth: -90, elevation: 80 }
const front = { azimuth: -90, elevation: 10 }
const materials = [
  { name: "Paper", color: testTheme.colors.background2, roughness: 0.7 },
  { name: "Ink", color: testTheme.colors.text, roughness: 0.5 },
  { name: "Clear", finish: "glass" },
]
const disc = { kind: "cylinder", radius: 10, height: 1, segments: 96 }
const tube = { kind: "cylinder", radius: 10, height: 40, segments: 96 }

const draw = (parts: readonly object[], camera: object = top) =>
  rasterize(readStudio({ camera, studio: { materials }, parts }), "drag").bitmap

function ink(printed: ReturnType<typeof draw>, plain?: ReturnType<typeof draw>) {
  const { pixels, width, height } = printed
  let count = 0,
    left = width,
    right = -1,
    top = height,
    bottom = -1,
    sx = 0,
    sy = 0
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x)
      if (pixels[i + 3]! < 250 || (plain ? plain.pixels[i]! - pixels[i]! < 60 : pixels[i]! > 90)) continue
      count++
      sx += x
      sy += y
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  return { count, wide: (right - left + 1) / width, tall: (bottom - top + 1) / height, x: sx / count, y: sy / count }
}

const refusal = (parts: readonly object[]) => {
  try {
    readStudio({ camera: top, studio: { materials }, parts })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
  return "drawn"
}

describe("print on a studio part", () => {
  it("prints a numeral on a dial face in its ink and nothing without it", () => {
    const plain = { name: "Dial", material: "Paper", shape: disc }
    expect(ink(draw([plain])).count).toBe(0)
    const printed = ink(
      draw([{ ...plain, print: [{ text: "8", size: 8, at: [0, 0, 1], facing: "+z", material: "Ink" }] }]),
    )
    expect(printed.count).toBeGreaterThan(200)
    expect(printed.tall).toBeGreaterThan(0.3)
  })

  it("keeps dark ink legible under a glass crystal", () => {
    const print = [{ text: "8", size: 8, at: [0, 0, 1], facing: "+z", material: "Ink", bold: true }]
    const dial = { name: "Dial", material: "Paper", shape: disc, print }
    const crystal = { name: "Crystal", material: "Clear", shape: disc, at: [0, 0, 2] }
    const camera = { azimuth: -70, elevation: 62 }
    expect(ink(draw([dial, crystal], camera)).count).toBeGreaterThan(ink(draw([dial], camera)).count * 0.7)
  })

  it("turns the print with its part", () => {
    const print = [{ text: "12", size: 3, at: [0, 6, 1], facing: "+z", material: "Ink" }]
    const still = ink(draw([{ name: "Dial", material: "Paper", shape: disc, print }]))
    const turned = ink(draw([{ name: "Dial", material: "Paper", shape: disc, print, rotate: [0, 0, 90] }]))
    expect(Math.abs(still.y - turned.y)).toBeGreaterThan(5)
    expect(still.wide).toBeGreaterThan(still.tall)
    expect(turned.tall).toBeGreaterThan(turned.wide)
  })

  it("wraps a label round a bottle at its true width, not stretched flat", () => {
    const text = "MMMM"
    const label = { text, size: 4, at: [0, 0, 0], facing: "-y", wrap: "z", material: "Ink" }
    const flat = { text, size: 4, at: [0, -10, 0], facing: "-y", material: "Ink" }
    const plain = draw([{ name: "Bottle", material: "Paper", shape: tube }], front)
    const wrapped = ink(draw([{ name: "Bottle", material: "Paper", shape: tube, print: [label] }], front), plain)
    const planar = ink(draw([{ name: "Bottle", material: "Paper", shape: tube, print: [flat] }], front), plain)
    expect(wrapped.count).toBeGreaterThan(200)
    expect(wrapped.wide).toBeLessThan(planar.wide * 0.97)
  })

  it("prints an opaque label over glass", () => {
    const label = { text: "WATER", size: 5, at: [0, 0, 0], facing: "-y", wrap: "z", color: testTheme.colors.text }
    const plain = draw([{ name: "Bottle", material: "Clear", shape: tube }], front)
    const glass = ink(draw([{ name: "Bottle", material: "Clear", shape: tube, print: [label] }], front), plain)
    expect(glass.count).toBeGreaterThan(200)
  })

  it("refuses prints an agent can fix, naming the field and the fix", () => {
    const part = (print: object) => [{ name: "Dial", material: "Paper", shape: disc, print: [print] }]
    const base = { text: "8", size: 2, at: [0, 0, 1], facing: "+z" }
    expect(refusal(part({ ...base, font: "No Such Face" }))).toMatch(/Dial print font .*Geist/)
    expect(refusal(part({ ...base, text: "x".repeat(65) }))).toMatch(/Dial print text .*64/)
    expect(refusal(part({ ...base, text: "\u{1F600}" }))).toMatch(/Dial print text .*letters/)
    expect(refusal(part({ ...base, material: "Gold" }))).toMatch(/Dial print material .*studio.materials/)
    expect(refusal(part({ ...base, wrap: "z", facing: "+z" }))).toMatch(/Dial print wrap .*facing/)
    expect(refusal(part({ ...base, picture: "https://example.com/a.png" }))).toMatch(/drop picture/)
  })

  it("draws a catalog font it holds no outlines for in the fallback face", () => {
    const at = { text: "8", size: 8, at: [0, 0, 1], facing: "+z", material: "Ink" }
    const fallback = draw([{ name: "Dial", material: "Paper", shape: disc, print: [{ ...at, font: "Lora" }] }])
    const serif = draw([{ name: "Dial", material: "Paper", shape: disc, print: [{ ...at, font: "Source Serif 4" }] }])
    expect(ink(fallback).count).toBeGreaterThan(200)
    expect([...fallback.pixels]).toEqual([...serif.pixels])
  })
})
