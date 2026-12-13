import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { rasterize } from "./studio-raster.js"
import { readStudio } from "./studio-scene.js"

const white = testTheme.colors.background
const panel = { direction: [0, 0, 1], color: testTheme.colors.accent5, intensity: 3, size: 0.3 }
const sphere = (environment?: unknown, material: object = { finish: "chrome" }, exposure = 1) =>
  readStudio({
    studio: { materials: [{ name: "Surface", ...material }], environment, exposure },
    parts: [{ name: "Ball", material: "Surface", shape: { kind: "sphere", radius: 1 } }],
  })
const draw = (...args: Parameters<typeof sphere>) => rasterize(sphere(...args), "drag").bitmap
const center = ({ width, height, pixels }: ReturnType<typeof draw>) => {
  const at = 4 * (Math.floor(height / 2) * width + Math.floor(width / 2))
  return [pixels[at]!, pixels[at + 1]!, pixels[at + 2]!] as const
}

describe("studio environment", () => {
  it("lights older scenes with the softbox preset", () => {
    const original = draw().pixels
    expect(
      draw({ preset: "softbox", rotation: 0, intensity: 1, lights: [] }).pixels.every((v, i) => v === original[i]),
    ).toBe(true)
  })
  it.each([{ preset: "daylight" }, { preset: "technical" }, { preset: "dark" }, { rotation: 90 }])(
    "changes the reflected room with %j",
    (setting) => {
      const original = draw().pixels
      expect(draw(setting).pixels.some((v, i) => Math.abs(v - original[i]!) > 40)).toBe(true)
    },
  )
  it.each([{ finish: "chrome" }, { finish: "glass", color: white }, { color: white }])(
    "shows an isolated coloured light on %j",
    (material) => {
      const [r, g, b] = center(draw({ intensity: 0, lights: [panel] }, material))
      expect(r).toBeGreaterThan(g)
      expect(g).toBeGreaterThan(b)
      expect(center(draw({ intensity: 0 }, material))).toEqual([0, 0, 0])
    },
  )
  it("spreads small reflections across rough metal", () => {
    const red = (size: number, roughness: number) =>
      center(draw({ intensity: 0, lights: [{ ...panel, size }] }, { finish: "chrome", roughness }))[0]
    const small = red(0.1, 0.7)
    expect(red(0.1, 0)).toBeGreaterThan(small)
    expect(red(0.7, 0.7)).toBeGreaterThan(small)
  })
  it("keeps neutral paint neutral, separates black from white and exposes even self-lit surfaces", () => {
    const bright = center(draw({}, { color: white }))
    expect(Math.max(...bright) - Math.min(...bright)).toBeLessThan(10)
    expect(Math.min(...bright)).toBeGreaterThan(200)
    expect(Math.max(...center(draw({}, { color: testTheme.colors.text })))).toBeLessThan(75)
    const glow = { color: white, emission: 0.25 }
    expect(center(draw({ intensity: 0 }, glow, 2))[0]).toBeGreaterThan(center(draw({ intensity: 0 }, glow))[0])
  })
  it("rolls off intense colours without clipping away their hue", () => {
    const glow = { color: testTheme.colors.accent5, emission: 2 }
    const [red, green, blue] = center(draw({ intensity: 0 }, glow))
    expect(red).toBeLessThan(255)
    expect(red - green).toBeGreaterThan(100)
    expect(green - blue).toBeGreaterThan(15)
  })
  it.each([
    [null, "environment"],
    [{ preset: "constructor" }, "preset"],
    [{ url: "sky" }, "url"],
    [{ rotation: 361 }, "rotation"],
    [{ intensity: Infinity }, "intensity"],
    [{ lights: Array(5).fill(panel) }, "lights"],
    [{ lights: [{ ...panel, size: 0 }] }, "size"],
    [{ lights: [{ ...panel, direction: [0, 0, 0] }] }, "direction"],
    [{ lights: [{ ...panel, color: "red" }] }, "color"],
    [{ lights: [{ ...panel, intensity: -1 }] }, "intensity"],
  ] as const)("names the invalid setting in %j", (setting, field) => {
    expect(() => sphere(setting)).toThrow(field)
  })
})
