import { expect, it } from "vitest"
import { gripReach } from "./grip-reach"

const box = (w: number, h: number) =>
  [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ] as const

it("keeps the drawn grip size for a mouse", () => {
  expect(gripReach(box(400, 300), false)).toBe(8)
})

it("gives a finger a larger grip on a large layer", () => {
  expect(gripReach(box(400, 300), true)).toBe(32)
})

it("never lets a grip reach a neighbour's on a small layer, and leaves its middle to move", () => {
  const reach = gripReach(box(40, 20), true)
  expect(reach).toBe(10)
  expect(reach).toBeLessThanOrEqual(20 / 2)
})

it("measures a turned layer along its own sides", () => {
  const turned = [
    { x: 0, y: 0 },
    { x: 30, y: 40 },
    { x: -10, y: 70 },
    { x: -40, y: 30 },
  ] as const
  expect(gripReach(turned, true)).toBe(25)
})

it("keeps the drawn size when a layer is already smaller than two grips", () => {
  expect(gripReach(box(6, 6), true)).toBe(8)
})
