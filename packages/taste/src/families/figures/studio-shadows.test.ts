import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const camera = { azimuth: 0, elevation: 80 }
const plate = { name: "Plate", material: "Base", shape: { kind: "box", size: [12, 40, 1] }, at: [0, 0, 0] }
const slab = (material: string, height: number) => ({
  name: "Slab",
  material,
  shape: { kind: "box", size: [10, 10, 1] },
  at: [0, 0, height],
})

function draw(base: object, cover: object, more: object = {}, height = 6) {
  const materials = [
    { name: "Base", ...base },
    { name: "Cover", ...cover },
  ]
  return rasterize(
    readStudio({ camera, studio: { materials, light: [-1, 0, 1], ...more }, parts: [plate, slab("Cover", height)] }),
    "view",
  )
}

function brightness({ bitmap: { width, height, pixels }, low, high }: ReturnType<typeof draw>, x: number, y: number) {
  const col = Math.floor(((x - low[0]) / (high[0] - low[0])) * width)
  const row = Math.floor(((y - low[1]) / (high[1] - low[1])) * height)
  const i = (row * width + col) * 4
  return (pixels[i]! + pixels[i + 1]! + pixels[i + 2]!) / 3
}

const matte = { color: testTheme.colors.accent1, roughness: 0.9 }
const opaque = { finish: "plastic" }
const glass = { finish: "glass" }
const steel = { finish: "steel" }

describe("studio shadows", () => {
  it("lets glass cast a light shadow where an opaque part casts a dark one", () => {
    const quiet = { shadows: { occlusion: 0 } }
    const shaded = draw(matte, opaque, quiet)
    const open = brightness(shaded, -12, 0)
    const solid = brightness(shaded, 7.5, 0)
    const clear = brightness(draw(matte, glass, quiet), 7.5, 0)
    expect(solid).toBeLessThan(open * 0.8)
    expect(clear).toBeGreaterThan(solid + (open - solid) / 2)
    expect(clear).toBeLessThan(open - 2)
  })

  it("darkens a metal plate beside a raised part, where the key light alone cannot", () => {
    const ratio = (more: object) => {
      const scene = draw(steel, opaque, { light: [0, 0, 1], ...more }, 2)
      return brightness(scene, 5.5, 0) / brightness(scene, 17, 0)
    }
    expect(ratio({ shadows: { occlusion: 1 } })).toBeLessThan(ratio({ shadows: { occlusion: 0 } }) - 0.05)
  })

  it("widens the shadow edge as softness grows", () => {
    const edge = (softness: number) => {
      const scene = draw(matte, opaque, { shadows: { softness, occlusion: 0 } })
      const open = brightness(scene, -12, 0),
        dark = brightness(scene, 7.5, 0)
      let between = 0
      for (let x = 5.5; x <= 13; x += 0.05) {
        const value = brightness(scene, x, 0)
        if (value > dark + (open - dark) * 0.1 && value < open - (open - dark) * 0.1) between++
      }
      return between
    }
    expect(edge(1)).toBeGreaterThan(edge(0) * 2)
  })

  it("refuses shadow settings out of range and names the fix", () => {
    expect(() => draw(matte, opaque, { shadows: { softness: 2 } })).toThrow(
      /studio shadows softness is a number from 0 to 1/,
    )
    expect(() => draw(matte, opaque, { shadows: { blur: 1 } })).toThrow(/softness, occlusion, radius; drop blur/)
    expect(() => draw(matte, opaque, { shadows: { radius: 0 } })).toThrow(/studio shadows radius/)
  })
})
