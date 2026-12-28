import { expect, it } from "vitest"
import { hairline } from "./hairlines.js"

it("leaves a line that rests, or is wide enough, as it is", () => {
  expect(hairline(1, 1, () => 0)).toEqual({ width: 1, strength: 1 })
  expect(hairline(3, 1, () => 1)).toEqual({ width: 3, strength: 1 })
  expect(hairline(0.5, 4, () => 1)).toEqual({ width: 0.5, strength: 1 })
})

it("puts the same ink on a wider line, and never leaps between resting and moving", () => {
  for (const zoom of [0.5, 1, 1.5]) {
    const widths = Array.from({ length: 101 }, (_, at) => hairline(1, zoom, () => at / 100))
    for (const { width, strength } of widths) expect(width * strength).toBeCloseTo(1, 10)
    const steps = widths.slice(1).map(({ width }, at) => (width - widths[at]!.width) * zoom)
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...steps)).toBeLessThan(0.1)
    expect(widths.at(-1)!.width * zoom).toBeCloseTo(2, 10)
  }
})
