import { expect, it } from "vitest"
import { cursorFlight, cursorLanding } from "./agent-cursor"

it.each([
  { left: -60, top: -34, width: 720, height: 406 },
  { left: -100, top: -71, width: 800, height: 480 },
])("points to the visible arc of a $width px ellipse crossing all four slide edges", (box) => {
  const landing = cursorLanding({ box, round: true }, { clientWidth: 600, clientHeight: 338 })

  if (landing === undefined) throw new Error("the slide shows part of the ellipse's outline")
  const { x, y } = landing
  expect(x).toBeGreaterThanOrEqual(0)
  expect(x).toBeLessThan(600)
  expect(y).toBeGreaterThanOrEqual(0)
  expect(y).toBeLessThan(338)
  const rx = box.width / 2
  const ry = box.height / 2
  expect(((x - box.left - rx) / rx) ** 2 + ((y - box.top - ry) / ry) ** 2).toBeCloseTo(1)
  expect(landing.above ? y : 338 - y).toBeGreaterThanOrEqual(29)
})

it("curves a long flight between its exact endpoints and keeps it under 300 ms", () => {
  const from = { x: 100, y: 100 }
  const to = { x: 440, y: 180 }
  const flight = cursorFlight(from, to, { clientWidth: 600, clientHeight: 500 })
  expect(flight.points[0]).toEqual(from)
  expect(flight.points.at(-1)).toEqual(to)
  expect(flight.points.some(({ x, y }) => x > 230 && x < 310 && y < 125)).toBe(true)
  expect(flight.duration).toBeLessThan(300)
  expect(flight.duration).toBeGreaterThan(
    cursorFlight(from, { x: 110, y: 100 }, { clientWidth: 600, clientHeight: 500 }).duration,
  )
})

it("carries its approach briefly through a reversal, then lands on the new target", () => {
  const from = { x: 250, y: 180 }
  const to = { x: 140, y: 200 }
  const flight = cursorFlight(from, to, { clientWidth: 600, clientHeight: 500 }, { x: 1, y: -0.25 })
  expect(flight.points[0]).toEqual(from)
  expect(flight.points[1]?.x).toBeGreaterThan(from.x)
  expect(flight.points[1]?.y).toBeLessThan(from.y)
  expect(flight.points.at(-1)).toEqual(to)
})
