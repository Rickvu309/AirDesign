import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"
import { pinPointNotes } from "./studio-pin-point.js"

const materials = [
  { name: "Red", color: testTheme.colors.accent5, roughness: 1 },
  { name: "Blue", color: testTheme.colors.accent1, roughness: 1 },
]
const block = { name: "Block", material: "Red", shape: { kind: "box", size: [40, 20, 10] }, at: [0, 0, 0] }
const stub = { name: "Stub", material: "Blue", shape: { kind: "sphere", radius: 2 }, at: [0, 0, 0] }

const sceneOf = (azimuth: number, pins: readonly object[], more: object = {}, parts: readonly object[] = [block]) =>
  readStudio({ studio: { materials }, camera: { azimuth, elevation: 30 }, parts, pins, ...more })
const drawn = (scene: ReturnType<typeof sceneOf>) => rasterize(scene, "drag")
const pinOf = (scene: ReturnType<typeof sceneOf>, on = "Block") => drawn(scene).pins.find((p) => p.on === on)!.point

const marker = (at: readonly number[]) => ({ ...stub, at })
const pixelAt = (scene: ReturnType<typeof sceneOf>, point: readonly [number, number]) => {
  const { bitmap, low, high } = drawn(scene)
  const scale = bitmap.width / (high[0] - low[0])
  const [x, y] = [Math.floor((point[0] - low[0]) * scale), Math.floor((point[1] - low[1]) * scale)]
  const i = (y * bitmap.width + x) * 4
  return [bitmap.pixels[i]!, bitmap.pixels[i + 1]!, bitmap.pixels[i + 2]!] as const
}

describe("studio pin at a point", () => {
  it("puts the dot on the named point of the part at three angles", () => {
    for (const azimuth of [20, 60, 110]) {
      const corner = [18, -8, 5] as const
      const scene = sceneOf(azimuth, [{ on: "Block", label: "Top corner", at: corner }])
      const withMark = sceneOf(azimuth, [{ on: "Stub", label: "Mark" }], {}, [block, marker(corner)])
      const point = pinOf(scene)
      const mark = pinOf(withMark, "Stub")
      expect(Math.hypot(point[0] - mark[0], point[1] - mark[1])).toBeLessThan(1.5)
    }
  })

  it("puts the dot on the named point through a wide lens", () => {
    const corner = [18, 8, 5] as const
    const camera = { azimuth: 60, elevation: 30, lens: 12 }
    const pinned = readStudio({
      studio: { materials },
      camera,
      parts: [block],
      pins: [{ on: "Block", label: "Corner", at: corner }],
    })
    const marked = readStudio({
      studio: { materials },
      camera,
      parts: [block, marker(corner)],
      pins: [{ on: "Stub", label: "Mark" }],
    })
    const point = pinOf(pinned),
      mark = pinOf(marked, "Stub")
    expect(pinPointNotes(pinned)).toEqual([])
    expect(Math.hypot(point[0] - mark[0], point[1] - mark[1])).toBeLessThan(1.5)
    const flat = pinOf(sceneOf(60, [{ on: "Block", label: "Corner", at: corner }]))
    expect(Math.hypot(point[0] - flat[0], point[1] - flat[1])).toBeGreaterThan(1.5)
  })

  it("follows apart, a part's pose and its scale", () => {
    const groups = [{ name: "Lid", apart: [0, 0, 30] }]
    const lid = { ...block, group: "Lid", scale: [0.5, 1, 1], rotate: [0, 0, 30] }
    const at = [10, 0, 5] as const
    const shut = pinOf(sceneOf(40, [{ on: "Block", label: "Edge", at }], { groups, pose: { apart: 0 } }, [lid]))
    const open = pinOf(sceneOf(40, [{ on: "Block", label: "Edge", at }], { groups, pose: { apart: 1 } }, [lid]))
    const marked = pinOf(
      sceneOf(40, [{ on: "Stub", label: "Mark" }], { groups, pose: { apart: 1 } }, [
        lid,
        { ...stub, group: "Lid", at: [10 * 0.5 * Math.cos(Math.PI / 6), 10 * 0.5 * Math.sin(Math.PI / 6), 5] },
      ]),
      "Stub",
    )
    expect(open[1]).toBeLessThan(shut[1] - 10)
    expect(Math.hypot(open[0] - marked[0], open[1] - marked[1])).toBeLessThan(1.5)
  })

  it("falls back to the anchor and names the nearest shown point when the point is hidden", () => {
    const hidden = sceneOf(20, [{ on: "Block", label: "Under", at: [0, 0, -5] }])
    const plain = sceneOf(20, [{ on: "Block", label: "Under" }])
    expect(pinOf(hidden)).toEqual(pinOf(plain))
    const [note] = pinPointNotes(hidden)
    expect(note).toMatch(/The point \[0, 0, -5\] pinned on "Block" is hidden/)
    const [, near] = note!.match(/Pin at (\[[^\]]+\])/)!
    const moved = sceneOf(20, [{ on: "Block", label: "Under", at: JSON.parse(near!) as number[] }])
    expect(pinPointNotes(moved)).toEqual([])
    expect(pinOf(moved)).not.toEqual(pinOf(plain))
  })

  it("names a hidden point's replacement clear of the part that hides it", () => {
    const rug = { name: "Rug", material: "Red", shape: { kind: "box", size: [200, 160, 2] }, at: [0, 0, 1] }
    const table = { name: "Table", material: "Blue", shape: { kind: "box", size: [80, 60, 30] }, at: [10, 0, 17] }
    const pinned = (at: readonly number[]) =>
      readStudio({
        studio: { materials },
        camera: { azimuth: 35, elevation: 35 },
        parts: [rug, table],
        pins: [{ on: "Rug", label: "Wool rug", at }],
      })
    const [note] = pinPointNotes(pinned([10, 0, 1]))
    const [, near] = note!.match(/Pin at (\[[^\]]+\])/)!
    const moved = pinned(JSON.parse(near!) as number[])
    expect(pinPointNotes(moved)).toEqual([])
    const { bitmap, low, high, pins } = rasterize(moved, "print")
    const scale = bitmap.width / (high[0] - low[0])
    const [cx, cy] = [(pins[0]!.point[0] - low[0]) * scale, (pins[0]!.point[1] - low[1]) * scale]
    const reach = bitmap.width * 0.02
    const blue = (x: number, y: number) => {
      const i = (Math.round(y) * bitmap.width + Math.round(x)) * 4
      const [r, , b] = [bitmap.pixels[i]!, bitmap.pixels[i + 1]!, bitmap.pixels[i + 2]!]
      return b > r + 40
    }
    for (let a = 0; a < 16; a++) {
      const turn = (a / 16) * 2 * Math.PI
      expect(blue(cx + reach * Math.cos(turn), cy + reach * Math.sin(turn)), `ring ${String(a)}`).toBe(false)
    }
  })

  it("sees a point on a section cap and not one the section cuts away", () => {
    const section = { at: [0, 0, 0], toward: [1, 0, 0], whole: [] }
    const cut = (at: readonly number[]) =>
      readStudio({
        studio: { materials, section },
        camera: { azimuth: 20, elevation: 30 },
        parts: [block],
        pins: [{ on: "Block", label: "Cut", at }],
      })
    expect(pinPointNotes(cut([0, -4, 1]))).toEqual([])
    expect(pinPointNotes(cut([18, -8, 5]))[0]).toMatch(/The point \[18, -8, 5\] pinned on "Block" is hidden/)
  })

  it("draws a figure without at exactly as before and says nothing", () => {
    const plain = sceneOf(20, [{ on: "Block", label: "Body" }])
    expect(pinPointNotes(plain)).toEqual([])
    expect(pixelAt(plain, pinOf(plain))[0]).toBeGreaterThan(0)
  })

  it("refuses a point that is not three numbers in reach", () => {
    expect(() => sceneOf(20, [{ on: "Block", label: "Body", at: [1, 2] }])).toThrow(/pin 1 at is a point \[x, y, z\]/)
    expect(() => sceneOf(20, [{ on: "Block", label: "Body", at: [1, 2, "3"] }])).toThrow(/pin 1 at/)
  })
})
