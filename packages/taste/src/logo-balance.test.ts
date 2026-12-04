import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { balancedLogos, logoBox, logoSpread } from "./logo-balance.js"

const cell = (x: number, w = 240, h = 120) => ({ x, y: 0, w, h })
const area = ({ w, h }: { readonly w: number; readonly h: number }) => w * h
const spread = (boxes: readonly { readonly w: number; readonly h: number }[]) =>
  Math.max(...boxes.map(area)) / Math.min(...boxes.map(area))

describe("balancedLogos", () => {
  const ratios = [1, 1.5, 2, 3, 4, 6]

  it("gives a mixed 1:1 to 6:1 wall at most 1.4 times area between its largest and smallest logo", () => {
    const boxes = balancedLogos(ratios.map((ratio, at) => ({ ratio, cell: cell(at * 260) })))
    expect(spread(boxes)).toBeLessThanOrEqual(1.4)
  })

  it("keeps each logo's own ratio, inside its cell and centred on it", () => {
    const cells = ratios.map((_, at) => cell(at * 260))
    const boxes = balancedLogos(ratios.map((ratio, at) => ({ ratio, cell: cells[at]! })))
    boxes.forEach((box, at) => {
      const room = cells[at]!
      expect(box.w / box.h).toBeCloseTo(ratios[at]!, 1)
      expect(box.w).toBeLessThanOrEqual(room.w)
      expect(box.h).toBeLessThanOrEqual(room.h)
      expect(Math.abs(box.x + box.w / 2 - (room.x + room.w / 2))).toBeLessThanOrEqual(1)
      expect(Math.abs(box.y + box.h / 2 - (room.y + room.h / 2))).toBeLessThanOrEqual(1)
    })
  })

  it("clamps the logos its cell cannot hold at the shared area, and still keeps the spread", () => {
    const logos = [
      { ratio: 1, cell: cell(0) },
      { ratio: 6, cell: cell(260) },
      { ratio: 6, cell: cell(520, 180, 120) },
      { ratio: 1, cell: cell(720, 240, 80) },
    ]
    const boxes = balancedLogos(logos)
    const clamped = boxes.filter((box, at) => box.w === logos[at]!.cell.w || box.h === logos[at]!.cell.h)
    expect(clamped.length).toBeGreaterThan(0)
    expect(spread(boxes)).toBeLessThanOrEqual(1.4)
  })

  it("keeps the spread for any mix of 1:1 to 6:1 logos in equal cells", () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 1, max: 6, noNaN: true }), { minLength: 2, maxLength: 12 }),
        fc.integer({ min: 120, max: 400 }),
        fc.integer({ min: 60, max: 200 }),
        (given, w, h) => {
          const boxes = balancedLogos(given.map((ratio, at) => ({ ratio, cell: cell(at * (w + 20), w, h) })))
          expect(spread(boxes)).toBeLessThanOrEqual(1.4)
        },
      ),
    )
  })

  it("lets one logo fill its cell", () => {
    expect(balancedLogos([{ ratio: 4, cell: cell(0, 400, 200) }])).toEqual([{ x: 0, y: 50, w: 400, h: 100 }])
  })

  it("shares at most the spread over the logo that fits least", () => {
    expect(logoSpread).toBeLessThan(1.4)
  })
})

describe("logoBox", () => {
  it("gives the logo the area it is asked, keeping its ratio", () => {
    const { w, h } = logoBox(4, { w: 400, h: 200 }, 10_000)
    expect(w * h).toBeCloseTo(10_000)
    expect(w / h).toBeCloseTo(4)
  })

  it("shrinks a logo its room cannot hold until it touches the room's sides", () => {
    expect(logoBox(4, { w: 2, h: 1 }, 1)).toEqual({ w: 2, h: 0.5 })
    expect(logoBox(0.5, { w: 2, h: 1 }, 1)).toEqual({ w: 0.5, h: 1 })
  })
})
