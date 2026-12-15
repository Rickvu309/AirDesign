import { describe, expect, it } from "vitest"
import { readStudio, stride } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"
import { studioFrame } from "./studio-frame.js"
import { pinPoints } from "./studio-pin-point.js"

const studio = {
  materials: [
    { name: "Oak", finish: "wood" },
    { name: "Metal", finish: "brass" },
    { name: "Clear", finish: "glass" },
  ],
}
const camera = { azimuth: -65, elevation: 24 }
function piece(shape: object, extra: object = {}, at?: number[]) {
  return readStudio({
    studio,
    camera,
    parts: [{ name: "Item", material: "Oak", shape, ...extra }],
    pins: [{ on: "Item", label: "Item", ...(at && { at }) }],
  })
}
function bounds(scene: ReturnType<typeof piece>) {
  const { world } = studioFrame(scene.camera)
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  const { faces } = scene
  for (let i = 0; i < faces.length; i += stride)
    for (const j of [i, i + 6, i + 12])
      world([faces[j]!, faces[j + 1]!, faces[j + 2]!]).forEach((n, k) => {
        low[k] = Math.min(low[k]!, n)
        high[k] = Math.max(high[k]!, n)
      })
  return { low, high }
}

describe("furniture dimensions in centimetres", () => {
  it.each([
    ["sofa", 280, 85],
    ["armchair", 90, 85],
    ["chair", 48, 82],
    ["stool", 42, 65],
    ["coffeeTable", 92, 36],
    ["diningTable", 180, 75],
    ["bed", 202, 107],
    ["rug", 324, 2],
    ["curtain", 100, 260],
    ["pendant", 52, 120],
    ["floorLamp", 46, 155],
    ["tableLamp", 32, 48],
    ["plant", 94, 185],
  ] as const)("draws and labels one grounded %s", (kind, width, height) => {
    const scene = piece({ kind })
    const { low, high } = bounds(scene)
    expect(low[2]).toBeCloseTo(0, 1)
    expect(Math.abs(high[2]! - height)).toBeLessThan(kind === "plant" ? 12 : 3)
    expect(Math.abs(high[0]! - low[0]! - width)).toBeLessThan(kind === "plant" ? 20 : 4)
    const view = rasterize(scene, "drag")
    expect(view.pins.map((p) => p.on)).toEqual(["Item"])
    expect(view.bitmap.pixels.some((value) => value > 0)).toBe(true)
  })
  it("mirrors the extended seat without moving the back", () => {
    const edge = (chaise: string) => {
      const { faces, camera: view } = piece({ kind: "sofa", chaise, seats: 3, arms: 18, cushions: 0 })
      let x = 0,
        y = Infinity
      for (let i = 0; i < faces.length; i += stride) {
        const p = studioFrame(view).world([faces[i]!, faces[i + 1]!, faces[i + 2]!])
        if (p[1] < y) [x, y] = p
      }
      return [Math.sign(x), Math.round(y)]
    }
    expect(edge("left")).toEqual([-1, -131])
    expect(edge("right")).toEqual([1, -131])
  })
  it("keeps the local pin on the finished top after a turn and a repeat", () => {
    const scene = piece(
      { kind: "coffeeTable", width: 110, finishes: { top: "Metal" } },
      { rotate: [0, 0, 90], repeat: { count: 2, step: [130, 0, 0] } },
      [0, 0, 36],
    )
    expect(pinPoints(scene)[0]).toBeDefined()
    expect(bounds(scene).high[0]).toBeCloseTo(185)
    expect(scene.names).toEqual(["Item"])
  })
  it.each([
    [{ kind: "sofa", seats: 2.5 }, /seats.*whole/],
    [{ kind: "bed", width: -1 }, /width.*number/],
    [{ kind: "rug", finishes: { drawer: "Oak" } }, /binding.*drawer/],
    [{ kind: "bed", length: 1 }, /depth.*length/],
  ] as const)("refuses %o with a repair", (shape, error) => expect(() => piece(shape)).toThrow(error))
})
