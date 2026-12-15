import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"
import { BlockPropertyError } from "../../tree/index.js"

const studio = {
  materials: [
    { name: "Red", color: testTheme.colors.accent5, roughness: 0.9 },
    { name: "Blue", color: testTheme.colors.accent1, roughness: 0.9 },
    { name: "Grey", color: testTheme.colors.text2, roughness: 0.9 },
  ],
}
const box = (size: readonly number[]) => ({ kind: "box", size, bevel: 0 })
const room = [
  { name: "Floor", material: "Grey", shape: box([600, 600, 4]), at: [0, 0, -2] },
  { name: "Far wall", material: "Blue", shape: box([600, 10, 280]), at: [0, 305, 140] },
  { name: "Near wall", material: "Red", shape: box([600, 10, 280]), at: [0, -305, 140] },
  { name: "Pole", material: "Red", shape: box([12, 12, 260]), at: [120, 150, 130] },
]
const pins = [
  { on: "Pole", label: "Pole" },
  { on: "Near wall", label: "Behind me" },
]
const standing = { eye: [0, -150, 150], azimuth: -90 }
const draw = (camera: object, parts: readonly object[] = room, quality: "drag" | "view" = "view") =>
  rasterize(readStudio({ studio: { ...studio, ground: 0.4 }, camera, parts, pins }), quality)

const reddish = (pixels: Uint8ClampedArray, i: number) =>
  pixels[i + 3]! > 0 && pixels[i]! > pixels[i + 2]! + 40 && pixels[i]! > pixels[i + 1]! + 40

function poleSpan({ bitmap: { width, height, pixels } }: ReturnType<typeof draw>, row: number) {
  let left = width,
    right = -1
  const y = Math.round(row * height)
  for (let x = 0; x < width; x++)
    if (reddish(pixels, (y * width + x) * 4)) {
      left = Math.min(left, x)
      right = Math.max(right, x)
    }
  return { left, right }
}

const bluish = ({ bitmap: { pixels } }: ReturnType<typeof draw>) => {
  let blue = 0
  for (let i = 0; i < pixels.length; i += 4)
    if (pixels[i + 3]! > 0 && pixels[i + 2]! > pixels[i]! + 40 && pixels[i + 2]! > pixels[i + 1]! + 40) blue++
  return blue / (pixels.length / 4)
}

const refusal = (camera: object) => {
  try {
    draw(camera)
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
  return ""
}

describe("studio eye view", () => {
  it("draws a true elevation at 0 and a true plan at 90, with and without a lens", () => {
    for (const elevation of [0, 90])
      for (const lens of [undefined, 50]) {
        const view = draw({ azimuth: -90, elevation, ...(lens ? { lens } : {}) }, room, "drag")
        expect(view.bitmap.width).toBeGreaterThan(0)
        expect(Number.isFinite(view.high[1] - view.low[1])).toBe(true)
      }
    const plan = draw({ azimuth: -90, elevation: 90 }, room, "drag")
    expect(plan.bitmap.width / plan.bitmap.height).toBeCloseTo(1, 1)
    const front = draw({ azimuth: -90, elevation: 0 }, room, "drag")
    expect(front.bitmap.width / front.bitmap.height).toBeGreaterThan(2)
  })

  it("stands inside the room and never lets the wall behind the eye cover the view", () => {
    const view = draw(standing)
    const { pixels } = view.bitmap
    let red = 0
    for (let i = 0; i < pixels.length; i += 4) if (reddish(pixels, i)) red++
    expect(red).toBeGreaterThan(0)
    expect(red / (pixels.length / 4)).toBeLessThan(0.1)
    expect(view.pins.map((pin) => pin.on)).toEqual(["Pole"])
  })

  it("keeps verticals vertical when the view looks down", () => {
    for (const elevation of [0, 20]) {
      const view = draw({ ...standing, elevation })
      const high = poleSpan(view, 0.2),
        low = poleSpan(view, 0.5)
      expect(high.right).toBeGreaterThan(0)
      expect(Math.abs(high.left - low.left)).toBeLessThanOrEqual(1)
      expect(Math.abs(high.right - low.right)).toBeLessThanOrEqual(1)
    }
  })

  it("draws a normal lens by default so the room keeps its true size", () => {
    const normal = poleSpan(draw(standing), 0.5)
    const wide = poleSpan(draw({ ...standing, lens: 18 }), 0.5)
    expect(normal.right - normal.left).toBeGreaterThan(1.5 * (wide.right - wide.left))
  })

  it("draws from an eye inside a closed box and from an eye exactly on a wall", () => {
    const closed = [...room, { name: "Ceiling", material: "Grey", shape: box([600, 600, 4]), at: [0, 0, 282] }]
    expect(draw(standing, closed).bitmap.width).toBeGreaterThan(0)
    expect(draw({ ...standing, eye: [0, -300, 150] }).bitmap.width).toBeGreaterThan(0)
  })

  it("names the fix when an eye view is given something it cannot use", () => {
    expect(refusal({ eye: [0, 0, 150] })).toMatch(/azimuth/)
    expect(refusal({ ...standing, target: "Pole" })).toMatch(/leave target off/)
    expect(refusal({ ...standing, elevation: 50 })).toMatch(/-30 to 30/)
    expect(refusal({ ...standing, eye: [0, 150] })).toMatch(/\[x, y, z\]/)
  })

  it("cuts a section through a lens the same way it cuts one without", () => {
    const section = { at: [0, 0, 100], toward: [0, 0, 1] }
    for (const camera of [{ azimuth: -60, elevation: 40, lens: 35 }, standing]) {
      const whole = rasterize(readStudio({ studio, camera, parts: room }), "drag")
      const cut = rasterize(readStudio({ studio: { ...studio, section }, camera, parts: room }), "drag")
      expect(bluish(cut)).toBeGreaterThan(0)
      expect(bluish(cut)).toBeLessThan(0.7 * bluish(whole))
    }
  })

  it("draws dimensions through the eye and leaves out those behind it", () => {
    const up = (on: string) => ({ from: { on, at: [0, 0, -130] }, to: { on, at: [0, 0, 130] }, value: 2.6, unit: "m" })
    const scene = readStudio({
      studio: { ...studio, dimensions: [up("Pole"), up("Near wall")] },
      camera: standing,
      parts: room,
    })
    expect(scene.measures).toHaveLength(1)
    const [low, high] = scene.measures[0]!.points.map(([x]) => x)
    const { distance, center } = scene.lens!
    expect(low).toBeCloseTo(high!, 6)
    expect(low! - center[0]).toBeCloseTo((120 * distance) / 300, 3)
  })
})
