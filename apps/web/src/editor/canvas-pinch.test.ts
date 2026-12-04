import { expect, it } from "vitest"
import { middleOf, pinchedScale, spreadOf } from "./canvas-pinch"

it("zooms by how far the two fingers spread from where they started", () => {
  const start = {
    touches: [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
    ],
    scale: 0.5,
    point: { x: 300, y: 200 },
  } as const
  expect(
    pinchedScale(start, [
      { x: 50, y: 100 },
      { x: 250, y: 100 },
    ]),
  ).toBeCloseTo(1)
  expect(
    pinchedScale(start, [
      { x: 125, y: 100 },
      { x: 175, y: 100 },
    ]),
  ).toBeCloseTo(0.25)
})

it("keeps the zoom inside the canvas range however far the fingers go", () => {
  const start = {
    touches: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ],
    scale: 1,
    point: { x: 0, y: 0 },
  } as const
  expect(
    pinchedScale(start, [
      { x: 0, y: 0 },
      { x: 1000, y: 0 },
    ]),
  ).toBe(4)
  expect(
    pinchedScale(start, [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ]),
  ).toBe(0.1)
})

it("holds the slide point between the fingers", () => {
  expect(
    middleOf([
      { x: 10, y: 20 },
      { x: 30, y: 60 },
    ]),
  ).toEqual({ x: 20, y: 40 })
  expect(
    spreadOf([
      { x: 0, y: 0 },
      { x: 3, y: 4 },
    ]),
  ).toBe(5)
})
