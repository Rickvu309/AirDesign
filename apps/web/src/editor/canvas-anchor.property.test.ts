import fc from "fast-check"
import { expect, it } from "vitest"
import { anchorOffset } from "./canvas-anchor"

const length = fc.double({ min: -2000, max: 2000, noNaN: true })
const point = fc.record({ x: length, y: length })

function placed(left: number, top: number) {
  return { getBoundingClientRect: () => ({ left, top }) } as HTMLElement
}

it("puts the anchored slide point back under the same stage point after any resize, scale or pan", () => {
  fc.assert(
    fc.property(
      point,
      point,
      point,
      point,
      fc.record({ x: fc.double({ min: 0, max: 1920, noNaN: true }), y: fc.double({ min: 0, max: 1080, noNaN: true }) }),
      fc.double({ min: 0.02, max: 8, noNaN: true }),
      (stageAt, room, pan, at, slidePoint, scale) => {
        const paperAt = (moved: { x: number; y: number }) => ({
          x: stageAt.x + room.x + moved.x,
          y: stageAt.y + room.y + moved.y,
        })
        const now = paperAt(pan)
        const next = anchorOffset(
          placed(stageAt.x, stageAt.y),
          placed(now.x, now.y),
          { point: slidePoint, at },
          scale,
          pan,
        )
        const after = paperAt(next)
        expect(after.x + slidePoint.x * scale).toBeCloseTo(stageAt.x + at.x, 6)
        expect(after.y + slidePoint.y * scale).toBeCloseTo(stageAt.y + at.y, 6)
      },
    ),
    { numRuns: 500 },
  )
})
