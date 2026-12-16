import { describe, expect, it } from "vitest"
import { furniture } from "./studio-furniture.js"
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
    ["wardrobe", 180, 230],
    ["kitchen", 300, 116],
    ["island", 210, 90],
    ["shelf", 100, 180],
    ["door", 90, 220],
    ["window", 180, 150],
    ["stair", 90, 288],
    ["fridge", 80, 185],
    ["oven", 60, 60],
    ["washer", 60, 85],
    ["wc", 38, 78],
    ["basin", 80, 105],
    ["shower", 90, 210],
    ["altar", 153, 127],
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
  it("keeps the worktop clear when the sink and hob move to the island", () => {
    expect(bounds(piece({ kind: "kitchen", sink: false, hob: false })).high[2]).toBeCloseTo(90)
    expect(bounds(piece({ kind: "island", sink: true, hob: true })).high[2]).toBeGreaterThan(110)
  })
  it("turns the upper flight at the landing", () => {
    expect(bounds(piece({ kind: "stair", steps: 4 })).high[2]).toBeCloseTo(72)
    expect(() => piece({ kind: "stair", steps: 4, height: 288 })).toThrow(/height.*48.*88/)
    const left = bounds(piece({ kind: "stair", turn: "left" })),
      right = bounds(piece({ kind: "stair", turn: "right" }))
    expect(left.low[0]).toBeCloseTo(-right.high[0]!)
    expect(left.high[0]).toBeCloseTo(45)
    expect(right.high[0]).toBeGreaterThan(200)
  })
  it("opens the risers between two cut stringers that stand on the floor", () => {
    const under = (shape: object) =>
      furniture(shape).filter(({ at, shape: form }) => {
        const size = (form as { size: number[] }).size
        return Math.abs(at![0]!) < size[0]! / 2 && Math.abs(at![1]!) < size[1]! / 2 && at![2]! - size[2]! / 2 < 1
      })
    expect(under({ kind: "stair", steps: 15 })).toHaveLength(1)
    expect(under({ kind: "stair", steps: 15, open: true })).toEqual([])
    const open = furniture({ kind: "stair", steps: 15, open: true })
    const strings = open.filter(({ role }) => role === "stringers")
    expect(strings).toHaveLength(30)
    expect(Math.min(...strings.map(({ at, shape }) => at![2]! - (shape as { size: number[] }).size[2]! / 2))).toBe(0)
    expect(bounds(piece({ kind: "stair", steps: 15, open: true })).high[2]).toBeCloseTo(
      bounds(piece({ kind: "stair", steps: 15 })).high[2]!,
    )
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
  it("shows through a pane and keeps the frame solid", () => {
    const alpha = (glass?: string) => {
      const {
        bitmap: { pixels },
      } = rasterize(piece({ kind: "window", finishes: { glass } }), "drag")
      return pixels.filter((v, i) => i % 4 === 3 && v === 255).length
    }
    expect(alpha()).toEqual(alpha("Clear"))
    expect(alpha("Clear")).toBeLessThan(alpha("Oak") / 2)
  })
  it.each([
    [{ kind: "island", depth: 70, sink: true }, /depth.*83/],
    [{ kind: "stair", turn: "back" }, /turn.*left/],
    [{ kind: "kitchen", sink: "yes" }, /sink.*true/],
    [{ kind: "window", finishes: { glass: "Air" } }, /glass.*studio.materials/],
    [{ kind: "sofa", seats: 2.5 }, /seats.*whole/],
    [{ kind: "bed", width: -1 }, /width.*number/],
    [{ kind: "rug", finishes: { drawer: "Oak" } }, /binding.*drawer/],
    [{ kind: "bed", length: 1 }, /depth.*length/],
  ] as const)("refuses %o with a repair", (shape, error) => expect(() => piece(shape)).toThrow(error))
})

describe("fittings with no finish of their own", () => {
  it("draws a kitchen's handles, tap and sink in steel, not in the cabinet's wood", () => {
    const metal = (scene: ReturnType<typeof piece>) => scene.surfaces.filter(({ metalness }) => metalness === 1).length
    expect(metal(piece({ kind: "kitchen" }))).toBe(1)
    expect(metal(piece({ kind: "kitchen", finishes: { handles: "Oak", hardware: "Oak", sink: "Oak" } }))).toBe(0)
    expect(metal(piece({ kind: "sofa" }))).toBe(0)
  })
})
