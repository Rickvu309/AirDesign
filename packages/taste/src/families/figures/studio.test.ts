import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"
import { BlockPropertyError } from "../../tree/index.js"

const red = { name: "Red", color: testTheme.colors.accent5, metalness: 0.65, roughness: 0.18 }
const blue = { name: "Blue", color: testTheme.colors.accent1 }
const studio = { materials: [red, blue] }
const camera = { azimuth: 0, elevation: 30 }
const shape = { kind: "sphere", radius: 2, segments: 16 }
const front = { name: "Front", material: "Red", at: [4 * Math.sqrt(3), 0, 4], shape }
const rear = { name: "Rear", material: "Blue", shape }
const pins = [
  { on: front.name, label: "Cap" },
  { on: rear.name, label: "Hub" },
]
const draw = (parts: readonly object[], more: object = {}) =>
  rasterize(readStudio({ studio, camera, parts, pins, ...more }), "drag")
const mid = ({ bitmap: { width, height, pixels } }: ReturnType<typeof draw>) => {
  const i = (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4
  return [...pixels.slice(i, i + 4)]
}

describe("studio figures", () => {
  it("keeps the near material and its label regardless of insertion order", () => {
    const first = draw([front, rear]),
      last = draw([rear, front])
    expect(first.pins.map((p) => p.on)).toEqual(["Front", "Rear"])
    expect(first.pins).toEqual(last.pins)
    expect(mid(first)).toEqual(mid(last))
    expect(mid(first)[0]).toBeGreaterThan(mid(first)[2]!)
    expect(first.bitmap.pixels[3]).toBe(0)
  })
  it("reveals the second pin when a group explodes and restores it on reassembly", () => {
    const parts = [{ ...front, group: "Lid" }, rear]
    const groups = [{ name: "Lid", apart: [0, 8, 0] }]
    const apart = draw(parts, { groups, pose: { apart: 1 } })
    expect(apart.pins).toHaveLength(2)
    expect(apart.bitmap.height).toBeLessThan(apart.bitmap.width / 2)
    const shut = draw(parts, { groups, pose: { apart: 0 } }).pins
    expect(shut.map((p) => p.on)).toEqual(["Front", "Rear"])
    expect(shut[1]!.point).not.toEqual(apart.pins[1]!.point)
  })
  it("puts the dot of a part that shows nowhere on the part in front of it", () => {
    const { pins } = draw([front, rear], { pins: [{ on: rear.name, label: "Hub" }] })
    const [hub] = pins
    const [x, y] = [hub!.point[0], hub!.point[1]]
    const { pins: alone } = draw([front], { pins: [{ on: front.name, label: "Cap" }] })
    expect(Math.hypot(x - alone[0]!.point[0], y - alone[0]!.point[1])).toBeLessThan(2)
  })
  it("shows the inner material through the real bore of a rotated ring", () => {
    const ring = { ...front, rotate: [0, 60, 0], shape: { kind: "cylinder", height: 1, radius: 3, bore: 1 } }
    const cut = draw([rear, ring])
    expect(cut.pins).toHaveLength(2)
    expect(mid(cut)[2]).toBeGreaterThan(mid(cut)[0]!)
  })
  it("separates scaled instances in a circular array", () => {
    const wheel = draw([{ ...rear, at: [6, 0, 0], scale: [0.5, 1, 1], repeat: { count: 4, turn: 90 } }], {
      pins: [],
      camera: { azimuth: 0, elevation: 80 },
    })
    expect(mid(wheel)[3]).toBe(0)
    const { width, height, pixels } = wheel.bitmap
    const row = Math.floor(height / 2) * width
    for (const fraction of [0.125, 0.875]) expect(pixels[(row + Math.floor(width * fraction)) * 4 + 3]).toBe(255)
  })
  it("responds to exposure, light direction and finish", () => {
    const render = (more: object, material: object = red) =>
      mid(draw([front], { pins: [], studio: { materials: [material], ...more } }))
    const lit = render({ light: [0, 0, 1] })
    expect(render({ light: [0, 0, -1] })[0]).toBeLessThan(lit[0]!)
    expect(render({ light: [0, 0, 1], exposure: 0.1 })[0]).toBeLessThan(lit[0]!)
    expect(render({ light: [0, 0, 1] }, { ...red, roughness: 1 })).not.toEqual(lit)
  })
  it.each([
    { studio: { materials: [{ ...red, color: "red" }] } },
    { studio: { materials: [{ ...red, roughness: -0.01 }] } },
    { studio: { materials: [red, red] } },
    { studio: { ...studio, light: [0, 0, 0] } },
    { parts: [{ ...front, material: "Missing" }] },
    { parts: [{ ...front, scale: [0, 1, 1] }] },
    { parts: [{ ...front, rotate: [0, 0, Infinity] }] },
    { parts: [{ ...front, repeat: { count: 512, turn: 15 }, shape: { ...shape, segments: 128 } }] },
    { parts: [{ ...front, shape: { kind: "constructor" } }] },
  ])("refuses invalid or unbounded geometry and materials %#", (more) => {
    expect(() => readStudio({ studio, parts: [front], ...more })).toThrow(BlockPropertyError)
  })
})
