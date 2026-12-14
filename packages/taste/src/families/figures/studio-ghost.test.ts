import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { BlockPropertyError } from "../../tree/index.js"
import { rasterize } from "./studio-raster.js"
import { readStudio } from "./studio-scene.js"

const camera = { azimuth: 35, elevation: 28 }
const core = { kind: "box", size: [8, 8, 8] }
const shell = { kind: "sphere", radius: 16, segments: 48 }
const shellColor = testTheme.colors.background2

const draw = (shellMaterial: object, view = camera) =>
  rasterize(
    readStudio({
      camera: view,
      studio: {
        materials: [
          { name: "Core", color: testTheme.colors.accent5, roughness: 0.4 },
          { name: "Shell", ...shellMaterial },
        ],
      },
      parts: [
        { name: "Core", material: "Core", shape: core },
        { name: "Shell", material: "Shell", shape: shell },
      ],
    }),
    "drag",
  ).bitmap

const sample = (bitmap: ReturnType<typeof draw>, x: number, y: number) => {
  const i = 4 * (y * bitmap.width + x)
  const r = bitmap.pixels[i]!,
    g = bitmap.pixels[i + 1]!,
    b = bitmap.pixels[i + 2]!
  return { r, g, b, a: bitmap.pixels[i + 3]!, sat: r - Math.max(g, b), lum: (r + g + b) / 3 }
}

function across(bitmap: ReturnType<typeof draw>) {
  const y = Math.floor(bitmap.height / 2)
  let rim = -1
  for (let x = 0; x < bitmap.width; x++) {
    if (sample(bitmap, x, y).a > 0) {
      rim = x
      break
    }
  }
  return {
    rim: sample(bitmap, rim, y),
    wash: sample(bitmap, rim + 8, y),
    center: sample(bitmap, Math.floor(bitmap.width / 2), y),
  }
}

const bright = (bitmap: ReturnType<typeof draw>) => {
  let count = 0
  for (let i = 0; i < bitmap.pixels.length; i += 4) {
    const lum = (bitmap.pixels[i]! + bitmap.pixels[i + 1]! + bitmap.pixels[i + 2]!) / 3
    if (bitmap.pixels[i + 3]! > 0 && lum > 248) count++
  }
  return count
}

describe("a ghosted shell", () => {
  it("shows the part inside as itself, with a dark outline and a pale shell", () => {
    const ghost = draw({ finish: "ghost", color: shellColor })
    const glass = draw({ finish: "glass", color: shellColor })
    const solid = draw({ color: shellColor, roughness: 0.45 })
    const seen = across(ghost)
    expect(seen.center.sat).toBeGreaterThan(80)
    expect(seen.rim.lum).toBeLessThan(seen.wash.lum - 80)
    expect(seen.wash.lum).toBeGreaterThan(170)
    expect(across(solid).center.sat).toBeLessThan(20)
    expect(bright(glass)).toBeGreaterThan(bright(ghost))
  })

  it("keeps the inside readable from a second view, and a higher ghost number veils it more", () => {
    const side = across(draw({ finish: "ghost" }, { azimuth: 125, elevation: 18 }))
    const faint = across(draw({ finish: "ghost", ghost: 0.15 }))
    const thick = across(draw({ finish: "ghost", ghost: 0.9 }))
    expect(side.center.sat).toBeGreaterThan(40)
    expect(side.rim.lum).toBeLessThan(side.wash.lum - 25)
    expect(faint.center.sat).toBeGreaterThan(thick.center.sat)
  })

  it("refuses a ghost number on other finishes, and the glass knobs on a ghost", () => {
    const read = (material: object) =>
      readStudio({
        camera,
        studio: { materials: [{ name: "Case", ...material }] },
        parts: [{ name: "Shell", material: "Case", shape: { kind: "sphere", radius: 2 } }],
      })
    expect(read({ finish: "ghost" }).surfaces[0]!.ghost).toBeGreaterThan(0)
    expect(read({ finish: "ghost" }).surfaces[0]!.ghost).toBeLessThanOrEqual(1)
    expect(read({ finish: "ghost" }).surfaces[0]!.transmission).toBe(0)
    const refusal = (material: object) => {
      try {
        read(material)
      } catch (error) {
        if (error instanceof BlockPropertyError) return error.message
        throw error
      }
      return "drawn"
    }
    expect(refusal({ finish: "steel", ghost: 0.4 })).toMatch(/ghost is only for finish "ghost"/)
    expect(refusal({ finish: "ghost", ghost: 2 })).toMatch(/ghost is a number from 0 to 1/)
    expect(refusal({ finish: "ghost", transmission: 0.8 })).toMatch(/transmission is not for a ghost finish/)
    expect(refusal({ finish: "ghost", roughness: 0.2 })).toMatch(/roughness is not for a ghost finish/)
  })
})
