import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"
import { BlockPropertyError } from "../../tree/index.js"

const studio = {
  materials: [
    { name: "Red", color: testTheme.colors.accent5, roughness: 0.5 },
    { name: "Blue", color: testTheme.colors.accent1, roughness: 0.5 },
  ],
}
const ball = { kind: "sphere", radius: 2, segments: 24 }
const near = { name: "Near", material: "Red", at: [-4, 12, 0], shape: ball }
const far = { name: "Far", material: "Blue", at: [4, -12, 0], shape: ball }
const parts = [near, far]
const pins = [
  { on: "Near", label: "Near" },
  { on: "Far", label: "Far" },
]
const draw = (camera: object, more: object = {}, quality: "drag" | "view" | "print" = "view") =>
  rasterize(readStudio({ studio, camera: { azimuth: 90, elevation: 10, ...camera }, parts, pins, ...more }), quality)

const tally = ({ bitmap: { pixels } }: ReturnType<typeof draw>) => {
  let red = 0,
    blue = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3]! < 255) continue
    if (pixels[i]! > pixels[i + 2]!) red++
    else blue++
  }
  return { red, blue }
}

const colorAt = (view: ReturnType<typeof draw>, on: string) => {
  const pin = view.pins.find((each) => each.on === on)!
  const { width, pixels } = view.bitmap
  const scale = width / (view.high[0] - view.low[0])
  const x = Math.floor((pin.point[0] - view.low[0]) * scale),
    y = Math.floor((pin.point[1] - view.low[1]) * scale)
  const i = (y * width + x) * 4
  return pixels[i]! > pixels[i + 2]! ? "Red" : "Blue"
}

const edge = (view: ReturnType<typeof draw>, on: string) => {
  const { width, height, pixels } = view.bitmap
  let soft = 0
  for (let i = 0; i < width * height; i++) {
    const alpha = pixels[i * 4 + 3]!
    if (alpha === 0 || alpha === 255) continue
    const red = pixels[i * 4]! > pixels[i * 4 + 2]!
    if ((on === "Near") === red) soft++
  }
  return soft
}

describe("studio lens", () => {
  it("draws a nearer part larger through a lens and the same size without one", () => {
    const flat = tally(draw({}))
    expect(flat.red / flat.blue).toBeCloseTo(1, 1)
    const wide = tally(draw({ lens: 24 }))
    expect(wide.red / wide.blue).toBeGreaterThan(1.5)
    const long = tally(draw({ lens: 200 }))
    expect(long.red / long.blue).toBeLessThan(wide.red / wide.blue)
  })

  it("keeps each label on its own part at 15 mm and 200 mm", () => {
    for (const lens of [15, 200]) {
      const view = draw({ lens })
      expect(view.pins.map((pin) => pin.on).sort()).toEqual(["Far", "Near"])
      expect(colorAt(view, "Near")).toBe("Red")
      expect(colorAt(view, "Far")).toBe("Blue")
    }
  })

  it("frames a close-up of the target part", () => {
    const whole = tally(draw({ lens: 50 }))
    const close = tally(draw({ lens: 50, target: "Far" }))
    expect(close.blue / (close.red + close.blue)).toBeGreaterThan(0.9)
    expect(whole.blue / (whole.red + whole.blue)).toBeLessThan(0.6)
  })

  it("draws a part behind the camera without failing", () => {
    const view = draw({ lens: 15, target: "Far", zoom: 2 }, {}, "drag")
    expect(view.bitmap.width).toBeGreaterThan(0)
    expect(colorAt(view, "Far")).toBe("Blue")
  })

  it("blurs what is out of focus and keeps the focused part sharp", () => {
    const sharp = draw({ lens: 50 })
    const blurred = draw({ lens: 50, aperture: 4, focus: "Near" })
    expect(edge(blurred, "Far")).toBeGreaterThan(edge(sharp, "Far") * 3)
    expect(edge(blurred, "Near") * 2).toBeLessThan(edge(blurred, "Far"))
    expect(colorAt(blurred, "Near")).toBe("Red")
  })

  it.each([
    { lens: 5 },
    { lens: "50" },
    { aperture: 2 },
    { lens: 50, focus: "Near" },
    { lens: 50, aperture: 0.5 },
    { lens: 50, aperture: 2, focus: "Missing" },
    { target: "Missing" },
    { zoom: 0 },
    { fov: 40 },
  ])("refuses a camera it cannot draw %#", (camera) => {
    expect(() => readStudio({ studio, camera: { azimuth: 90, elevation: 10, ...camera }, parts })).toThrow(
      BlockPropertyError,
    )
  })
})
