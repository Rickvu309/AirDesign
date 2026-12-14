import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { BlockPropertyError } from "../../tree/index.js"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const camera = { azimuth: 0, elevation: 30 }
const glass = { name: "Clear", finish: "glass" }
const color = { name: "Paint", color: testTheme.colors.accent1 }
const shape = { kind: "sphere", radius: 2, segments: 32 }
const cover = { name: "Cover", material: glass.name, shape: { ...shape, radius: 2.5 }, at: [4 * Math.sqrt(3), 0, 4] }
const dial = { name: "Dial", material: color.name, shape }
const scene = (parts: readonly object[], options: object = {}, extra: object = {}, material: object = glass) =>
  readStudio({ camera, studio: { materials: [material, color], ...options }, parts, ...extra })
const render = (parts: readonly object[], options: object = {}, extra: object = {}, material: object = glass) =>
  rasterize(scene(parts, options, extra, material), "drag")
const center = ({ bitmap: { pixels, width, height } }: ReturnType<typeof render>) => {
  const at = 4 * (Math.floor(height / 2) * width + Math.floor(width / 2))
  return [...pixels.slice(at, at + 4)]
}
const pins = [
  { on: "Dial", label: "Dial" },
  { on: "Cover", label: "Cover" },
]

describe("product shots", () => {
  it("shows the dial and its label under a glass cover in either draw order", () => {
    const a = render([cover, dial], {}, { pins })
    const b = render([dial, cover], {}, { pins })
    expect(a.pins.map((p) => p.on).sort()).toEqual(["Cover", "Dial"])
    expect(b.pins.map((p) => p.on).sort()).toEqual(["Cover", "Dial"])
    expect(center(a)).toEqual(center(b))
    const [solid, shell] = a.pins.map((pin) => pin.point)
    expect(Math.hypot(solid![0] - shell![0], solid![1] - shell![1])).toBeGreaterThan(shape.radius)
    const [r, , blue, alpha] = center(a)
    expect(blue).toBeGreaterThan(r!)
    expect(alpha).toBe(255)
    const only = center(render([cover]))[3]!
    expect(only).toBeGreaterThan(0)
    expect(only).toBeLessThan(255)
  })
  it("separates the pins when every pixel of glass has a solid behind it", () => {
    const covered = render(
      [
        { ...cover, shape },
        { ...dial, shape: cover.shape },
      ],
      {},
      { pins },
    )
    expect(covered.pins).toHaveLength(2)
    const [a, b] = covered.pins.map((pin) => pin.point)
    expect(Math.hypot(a![0] - b![0], a![1] - b![1])).toBeGreaterThan(shape.radius / 4)
  })
  it("keeps the glass clear when highlighting the dial and hides the dial behind opaque glass", () => {
    expect(render([dial, cover], {}, { pins, highlight: "Dial" }).pins).toHaveLength(2)
    const opaque = render([dial, cover], {}, { pins }, { ...glass, transmission: 0 })
    expect(opaque.pins.map((p) => p.on)).toEqual(["Dial", "Cover"])
    expect(center(opaque)[3]).toBe(255)
  })
  it("does not reveal a lens through a solid part", () => {
    const rear = { ...cover, shape, at: [0, 0, 0] }
    const front = { ...dial, at: cover.at, shape: cover.shape }
    const screen = render([front, rear], {}, { pins })
    expect(screen.pins.map((p) => p.on)).toEqual(["Dial", "Cover"])
    expect(center(screen)).toEqual(center(render([front])))
  })
  it("names the part with a malformed profile", () => {
    const shape = {
      kind: "lathe",
      profile: [
        [0, 0],
        [4, 4],
        [0, 4],
        [4, 0],
      ],
    }
    expect(() => scene([dial, { ...dial, name: "Metal collar", shape }])).toThrow(/Metal collar.*crosses/)
  })
  it("places a soft footprint under the model and keeps its clear corners", () => {
    const plain = render([dial])
    const off = render([dial], { ground: 0 })
    expect(off.bitmap.pixels.every((v, i) => v === plain.bitmap.pixels[i])).toBe(true)
    const shaded = render([dial], { ground: 0.8 })
    const { pixels, width, height } = shaded.bitmap
    const shadow = pixels.filter((v, i) => i % 4 === 3 && v > 0 && v < 255 && i > width * height * 2)
    expect(shadow.length).toBeGreaterThan(width)
    expect(new Set(shadow).size).toBeGreaterThan(10)
    expect(pixels[3]).toBe(0)
    expect(pixels.at(-1)).toBe(0)
    expect(center(shaded)[3]).toBe(255)
  })
  it("keeps a glass cap visible when the ground is on", () => {
    const shot = render([cover], { ground: 0.6 })
    const alpha = center(shot)[3]!
    expect(alpha).toBeGreaterThan(0)
    expect(alpha).toBeLessThan(255)
  })
  it.each([-0.1, 1.2, null, "0.5"])("rejects invalid shadow and transmission values %j", (value) => {
    expect(() => scene([dial], { ground: value })).toThrow(BlockPropertyError)
    expect(() => scene([cover], {}, {}, { ...glass, transmission: value })).toThrow(BlockPropertyError)
  })
})
