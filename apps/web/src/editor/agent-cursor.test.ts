import { expect, it } from "vitest"
import { cursorLanding } from "./agent-cursor"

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
