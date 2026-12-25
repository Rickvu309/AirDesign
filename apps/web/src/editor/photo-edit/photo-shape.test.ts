import { expect, it } from "vitest"
import { innerShare, markOf, onOriginal, turnedGrowth } from "./photo-shape"

const natural = { width: 1500, height: 1000 }

it("keeps the middle in the middle and turns the rest back to where the original holds it", () => {
  expect(onOriginal({ x: 0.5, y: 0.5 }, natural, 7)).toEqual({ x: 0.5, y: 0.5 })
  expect(onOriginal({ x: 0.2, y: 0.8 }, natural, 0)).toEqual({ x: 0.2, y: 0.8 })
  const right = onOriginal({ x: 1, y: 0.5 }, natural, 10)
  const reach = 750 * innerShare(natural, 10)
  expect(right.x).toBeCloseTo(0.5 + (reach * Math.cos(Math.PI / 18)) / 1500, 4)
  expect(right.y).toBeCloseTo(0.5 - (reach * Math.sin(Math.PI / 18)) / 1000, 4)
})

it("grows a turned photo until no empty corner shows", () => {
  expect(turnedGrowth(natural, 0)).toBe(1)
  expect(turnedGrowth(natural, 5)).toBeCloseTo(turnedGrowth(natural, -5), 9)
  for (const degrees of [1, 5, 15])
    for (const x of [0, 1])
      for (const y of [0, 1]) {
        const corner = onOriginal({ x, y }, natural, degrees)
        expect(Math.min(corner.x, corner.y, 1 - corner.x, 1 - corner.y)).toBeGreaterThanOrEqual(0)
      }
})

it("sends a stroke as fractions of the original, with a width of its long side and no more than 400 points", () => {
  const points = Array.from({ length: 5_000 }, (_, at) => ({ x: at / 10, y: 100 + 80 * Math.sin(at / 40) }))
  const mark = markOf({ width: 30, points }, { width: 600, height: 400 }, natural, 0)
  if (!("points" in mark)) throw new Error("a stroke became a box")
  expect(mark.width).toBeCloseTo(0.05, 5)
  expect(mark.points.length).toBeLessThanOrEqual(400)
  expect(mark.points[0]).toEqual([0, 0.25])
  expect(mark.points.at(-1)![0]).toBeCloseTo(499.9 / 600, 4)
})

it("keeps a single tap", () => {
  expect(markOf({ width: 30, points: [{ x: 300, y: 200 }] }, { width: 600, height: 400 }, natural, 0)).toEqual({
    width: 0.05,
    points: [[0.5, 0.5]],
  })
})
