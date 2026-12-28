import { expect, it } from "vitest"
import type { Placed } from "@/editing/slide-geometry"
import { askPlace } from "./ask-here"

type Thing = Pick<Placed, "bounds" | "corners">

function thing(left: number, top: number, right: number, bottom: number, turned = 0): Thing {
  const [cos, sin] = [Math.cos(turned), Math.sin(turned)]
  const [x, y] = [(left + right) / 2, (top + bottom) / 2]
  const at = (px: number, py: number) => ({
    x: x + (px - x) * cos - (py - y) * sin,
    y: y + (px - x) * sin + (py - y) * cos,
  })
  const corners = [at(left, top), at(right, top), at(right, bottom), at(left, bottom)] as const
  const [xs, ys] = [corners.map((corner) => corner.x), corners.map((corner) => corner.y)]
  return {
    corners,
    bounds: { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) },
  }
}

const place = (things: readonly Thing[], others: readonly Thing[] = [], more = {}) =>
  askPlace({
    things,
    others: others.map(({ bounds }) => bounds),
    scale: 0.5,
    picture: { width: 960, height: 540 },
    finger: false,
    ...more,
  })

it("stands close above a thing, and further from a narrow or turned one, where its grips are", () => {
  expect(place([thing(400, 400, 900, 600)])).toEqual({ x: 243, y: 154 })
  expect(place([thing(600, 400, 700, 600)])).toEqual({ x: 243, y: 140 })
  expect(place([thing(600, 400, 700, 600)], [], { finger: true })).toEqual({ x: 243, y: 128 })
  expect(place([thing(500, 400, 700, 600, Math.PI / 4)])?.y).toBeLessThan(130)
  expect(place([thing(400, 400, 900, 600, Math.PI)])?.y).toBeCloseTo(140)
})

it("goes under, right or left of the thing when something else is above it", () => {
  const [title, line, foot] = [thing(400, 240, 1000, 390), thing(400, 410, 1000, 500), thing(400, 510, 1000, 900)]
  expect(place([line])).toEqual({ x: 268, y: 159 })
  expect(place([line], [title])).toEqual({ x: 268, y: 278 })
  expect(place([line], [title, foot])).toEqual({ x: 528, y: 211.5 })
  expect(place([line], [title, foot, thing(1020, 0, 1920, 1080)])).toEqual({ x: 8, y: 211.5 })
  expect(place([line], [title, foot, thing(0, 0, 390, 1080), thing(1010, 0, 1920, 1080)])).toBeNull()
  expect(place([line], [thing(0, 0, 1920, 1080)])).toEqual({ x: 268, y: 159 })
})

it("stays inside the picture, and stands nowhere when there is no room", () => {
  expect(place([thing(400, 20, 900, 200)])).toEqual({ x: 243, y: 128 })
  expect(place([thing(-200, 400, 500, 600)])?.x).toBe(43)
  expect(place([thing(-200, 400, 500, 600)], [thing(0, 0, 1920, 1080)])?.x).toBe(43)
  expect(place([thing(1700, 400, 2400, 600)])?.x).toBe(788)
  expect(place([thing(100, 40, 1820, 1040)])).toBeNull()
  expect(place([thing(400, 1100, 900, 1300)])).toBeNull()
  expect(place([thing(0, 0, 100, 100)], [], { picture: { width: 100, height: 178 } })).toBeNull()
  expect(place([])).toBeNull()
})

it("stands above several things together", () => {
  expect(place([thing(200, 700, 300, 800), thing(700, 400, 900, 500)])).toEqual({ x: 193, y: 154 })
})
