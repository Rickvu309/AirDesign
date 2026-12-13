import { embeddedPngLimits } from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const paint = { name: "Paint", color: testTheme.colors.accent1, roughness: 0.5 }
const plate = (turn: number) =>
  readStudio({
    camera: { azimuth: 0, elevation: 10 },
    studio: { materials: [paint] },
    parts: [{ name: "Plate", material: paint.name, shape: { kind: "box", size: [1, 40, 10] }, rotate: [turn, 0, 0] }],
  })

function wobble(turn: number) {
  const { width, height, pixels } = rasterize(plate(turn), "print").bitmap
  const tops: number[] = []
  for (let x = Math.round(width * 0.2); x < width * 0.8; x++) {
    let filled = 0
    for (let y = 0; y < height / 2; y++) filled += pixels[(y * width + x) * 4 + 3]! / 255
    tops.push(filled)
  }
  const n = tops.length,
    mean = (n - 1) / 2
  const average = tops.reduce((a, b) => a + b, 0) / n
  let slope = 0,
    spread = 0
  tops.forEach((top, k) => {
    slope += (k - mean) * (top - average)
    spread += (k - mean) ** 2
  })
  slope /= spread
  const residual = tops.map((top, k) => top - average - slope * (k - mean))
  return { width, rms: Math.sqrt(residual.reduce((a, r) => a + r * r, 0) / n) }
}

describe("sharp studio prints", () => {
  it.each([3, 7, 13])("draws a straight edge turned %i degrees without stair steps", (turn) => {
    expect(wobble(turn).rms).toBeLessThan(0.1)
  })

  it.each([3, 7, 13])("prints a wide figure turned %i degrees at the largest picture side Doom keeps", (turn) => {
    const { width } = wobble(turn)
    expect(width).toBeGreaterThanOrEqual(embeddedPngLimits.side - 1)
    expect(width).toBeLessThanOrEqual(embeddedPngLimits.side)
  })
})
