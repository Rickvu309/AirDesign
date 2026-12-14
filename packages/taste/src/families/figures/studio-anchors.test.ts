import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const materials = [
  { name: "Red", color: testTheme.colors.accent5, roughness: 1 },
  { name: "Blue", color: testTheme.colors.accent1, roughness: 1 },
]
const race = {
  name: "Race",
  material: "Red",
  shape: { kind: "cylinder", radius: 18, bore: 14, height: 8, segments: 80 },
}
const balls = {
  name: "Balls",
  material: "Blue",
  shape: { kind: "sphere", radius: 3, segments: 24 },
  at: [11, 0, 0],
  repeat: { count: 8, turn: 45 },
}
const pins = [
  { on: race.name, label: "Outer race" },
  { on: balls.name, label: "Rolling elements" },
]
const draw = (turn: number, parts: readonly object[] = [race, balls], more: object = {}) =>
  rasterize(
    readStudio({ studio: { materials }, camera: { azimuth: turn % 360, elevation: 42 }, parts, pins, ...more }),
    "drag",
  )

type Drawn = ReturnType<typeof draw>
const pixelOf = ({ bitmap: { width }, low, high }: Drawn, [x, y]: readonly [number, number]) => {
  const scale = width / (high[0] - low[0])
  return [Math.floor((x - low[0]) * scale), Math.floor((y - low[1]) * scale)] as const
}
const reach = (drawn: Drawn, point: readonly [number, number], red: boolean) => {
  const { width, height, pixels } = drawn.bitmap
  const [px, py] = pixelOf(drawn, point)
  const holds = (r: number) => {
    for (let y = py - r; y <= py + r; y++)
      for (let x = px - r; x <= px + r; x++) {
        if (x < 0 || y < 0 || x >= width || y >= height) return false
        const i = (y * width + x) * 4
        if (pixels[i + 3] !== 255 || pixels[i]! > pixels[i + 2]! !== red) return false
      }
    return true
  }
  let r = 0
  while (holds(r + 1)) r++
  return r
}
const pinOn = (drawn: Drawn, on: string) => drawn.pins.find((p) => p.on === on)!.point

describe("studio pin anchors", () => {
  it("sets each dot well inside a ring and a repeated ball through a full turn", () => {
    for (let azimuth = 35; azimuth < 395; azimuth += 30) {
      const drawn = draw(azimuth)
      expect(drawn.pins.map((p) => p.on)).toEqual(["Race", "Balls"])
      expect(reach(drawn, pinOn(drawn, "Race"), true)).toBeGreaterThanOrEqual(5)
      expect(reach(drawn, pinOn(drawn, "Balls"), false)).toBeGreaterThanOrEqual(5)
    }
  })
  it("keeps the ball dot on one ball as the camera turns", () => {
    const steps = Array.from({ length: 24 }, (_, i) => draw(35 + i * 15))
    const moves = steps.map((drawn, i) => {
      const next = steps[(i + 1) % steps.length]!
      const [ax, ay] = pixelOf(drawn, pinOn(drawn, "Balls")),
        [bx, by] = pixelOf(next, pinOn(next, "Balls"))
      return Math.hypot(ax - bx, ay - by) / drawn.bitmap.width
    })
    expect(Math.max(...moves)).toBeLessThan(0.12)
  })
  it("labels a visible wire and refill inside a long cutaway at print resolution", () => {
    const rotate = [-90, 0, 0]
    const parts = [
      {
        name: "Shell",
        material: "Red",
        rotate,
        shape: { kind: "cylinder", radius: 5, bore: 4, height: 150, sweep: 270 },
      },
      { name: "Refill", material: "Blue", rotate, shape: { kind: "cylinder", radius: 0.5, height: 110 } },
      {
        name: "Spring",
        material: "Red",
        rotate,
        at: [0, -48, 0],
        shape: { kind: "helix", radius: 2.3, tube: 0.25, height: 11, turns: 9, segments: 24 },
      },
    ]
    const labels = ["Refill", "Spring"].map((on) => ({ on, label: on }))
    const scene = readStudio({ studio: { materials }, camera: { azimuth: 18, elevation: 26 }, parts, pins: labels })
    expect(rasterize(scene, "print").pins.map((p) => p.on)).toEqual(["Refill", "Spring"])
  })

  it("offers spare spots only well inside the dot's own part, and none for an exact point", () => {
    const drawn = draw(35)
    for (const { on, spots } of drawn.pins) {
      expect(spots?.length).toBeGreaterThan(8)
      for (const spot of spots ?? []) expect(reach(drawn, spot, on === "Race")).toBeGreaterThanOrEqual(1)
    }
    const exact = draw(35, [race, balls], { pins: [{ on: "Race", label: "Rim", at: [0, 16, 4] }] })
    expect(exact.pins.map((p) => [p.on, "spots" in p])).toEqual([["Race", false]])
  })

  it("drops the dot on a part seen edge-on and restores it when the part turns to face the camera", () => {
    const { repeat: _, ...single } = balls
    const ball = { ...single, at: [0, 0, 9] }
    const at = (tilt: number) => {
      const disc = {
        name: "Race",
        material: "Red",
        rotate: [tilt, 0, 0],
        shape: { kind: "cylinder", radius: 6, height: 0.02, segments: 48 },
      }
      const scene = readStudio({
        studio: { materials },
        camera: { azimuth: 0, elevation: 30 },
        parts: [disc, ball],
        pins,
      })
      return rasterize(scene, "drag").pins.map((p) => p.on)
    }
    expect(at(90)).toEqual(["Balls"])
    expect(at(45)).toEqual(["Race", "Balls"])
  })
})
