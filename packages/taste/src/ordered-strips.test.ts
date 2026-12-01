import { describe, expect, it } from "vitest"

import { orderedStrips } from "./blocks/ordered-strips.js"

const values = [126, 78, 62, 48, 36, 30, 26]
const readingOrder = (areas: readonly { x: number; y: number }[]) =>
  areas.map((area, at) => ({ ...area, at })).toSorted((a, b) => a.y - b.y || a.x - b.x)

describe("orderedStrips", () => {
  it("tiles the whole area, each part sized by its value", () => {
    const areas = orderedStrips(values, 2.5, 1)
    const total = values.reduce((sum, value) => sum + value, 0)
    areas.forEach(({ w, h }, at) => expect(w * h).toBeCloseTo((values[at]! / total) * 2.5, 6))
    for (const { x, y, w, h } of areas) {
      expect(x + w).toBeLessThanOrEqual(2.5 + 1e-9)
      expect(y + h).toBeLessThanOrEqual(1 + 1e-9)
    }
  })

  it("keeps sizes falling in reading order, row by row from the top left", () => {
    const order = readingOrder(orderedStrips(values, 2.5, 1)).map(({ at }) => at)
    expect(order).toEqual(values.map((_, at) => at))
  })

  it("keeps every part under four to one", () => {
    for (const { w, h } of orderedStrips(values, 2.5, 1)) expect(Math.max(w / h, h / w)).toBeLessThan(4)
  })
})
