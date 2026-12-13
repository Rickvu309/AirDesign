import { embeddedPng } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { encoded, fitted, nearLossless, type Raster } from "./studio-png.js"
import { reduce } from "./studio-raster.js"

const size = 160
const half = size / 2

function picture(): Raster {
  let seed = 7
  const noise = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) % 13) - 6
  const pixels = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const grain = x < half ? () => 0 : noise
      pixels.set([x + y + grain(), x + y + grain(), y + grain(), y < 8 ? 120 : 255], i)
    }
  return { width: size, height: size, pixels }
}

function widthOf(asset: string) {
  return Buffer.from(asset.split(",")[1]!, "base64").readUInt32BE(16)
}

describe("studio pictures", () => {
  it("keeps alpha and smooth shading exact and moves textured colour by at most two", () => {
    const before = picture()
    const after = nearLossless(before).pixels
    let moved = 0
    for (let i = 0; i < after.length; i++) {
      const gap = Math.abs(after[i]! - before.pixels[i]!)
      const x = Math.floor(i / 4) % size
      expect(gap).toBeLessThanOrEqual(i % 4 === 3 || x < half - 4 || before.pixels[i - (i % 4) + 3] !== 255 ? 0 : 2)
      moved += gap ? 1 : 0
    }
    expect(moved).toBeGreaterThan(size * half)
  })

  it("keeps the exact picture when it fits", () => {
    const shrink = () => {
      throw new Error("shrunk a picture that fits")
    }
    const exact = encoded(picture())
    expect(fitted(picture(), exact.length, shrink)).toBe(exact)
  })

  it("keeps full size when the gentle encoding fits", () => {
    const exact = encoded(picture())
    const shrinks: number[] = []
    const limit = Math.round(exact.length * 0.9)
    const asset = fitted(picture(), limit, (raster, factor) => (shrinks.push(factor), reduce(raster, factor)))
    expect(shrinks).toEqual([])
    expect(asset.length).toBeLessThanOrEqual(limit)
    expect(widthOf(asset)).toBe(size)
    expect(embeddedPng(asset)).toBeTruthy()
  })

  it("keeps full size when the near-lossless encoding fits a picture well over the limit", () => {
    const exact = encoded(picture())
    const limit = Math.round(exact.length / 1.65)
    expect(encoded(nearLossless(picture(), 2), 6).length).toBeLessThanOrEqual(limit)
    const shrinks: number[] = []
    const asset = fitted(picture(), limit, (raster, factor) => (shrinks.push(factor), reduce(raster, factor)))
    expect(shrinks).toEqual([])
    expect(widthOf(asset)).toBe(size)
  })

  it("shrinks a far oversized picture once instead of retrying at full size", () => {
    const exact = encoded(picture())
    const shrinks: number[] = []
    const limit = Math.round(exact.length / 2)
    const asset = fitted(picture(), limit, (raster, factor) => (shrinks.push(factor), reduce(raster, factor)))
    expect(asset.length).toBeLessThanOrEqual(limit)
    expect(shrinks.length).toBeLessThanOrEqual(2)
    expect(shrinks[0]).toBeGreaterThan(1)
    expect(widthOf(asset)).toBeGreaterThan(size / 1.5)
  })
})
