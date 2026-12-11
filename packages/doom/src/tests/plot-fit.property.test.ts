import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { type PlotArea, type PlotReach, plotFit, plotPairs } from "../layout/index.js"

function everyPair(reaches: readonly PlotReach[], room: number): PlotArea {
  const all: readonly PlotReach[] = [{ from: 0, to: 1, before: 0, after: 0 }, ...reaches]
  let size = room
  for (const low of all)
    for (const high of all) {
      const span = high.to - low.from
      if (span > 0) size = Math.min(size, (room - high.after + low.before) / span)
    }
  size = Math.max(0, size)
  return { start: Math.max(...all.map((each) => -each.before - each.from * size)), size }
}

const spots = [0, 0.25, 0.5, 0.5000000000000001, 0.75, 1, -0, 1e-300, 1 / 3, 2 / 3]
const spot = fc.oneof(
  fc.constantFrom(...spots),
  fc.double({ min: -2, max: 3, noNaN: true }),
  fc.double({ min: -9e307, max: 9e307, noNaN: true }),
)
const edge = fc.oneof(
  fc.constantFrom(0, -0, 8, -8, 12.5, -12.5),
  fc.double({ min: -5_000, max: 5_000, noNaN: true }),
  fc.double({ min: -1e7, max: 1e7, noNaN: true }),
)
const room = fc.oneof(fc.constantFrom(0, 1, 1720, 760), fc.double({ min: 0, max: 100_000, noNaN: true }))

const reach = fc.oneof(
  fc
    .record({
      at: spot,
      own: fc.double({ min: 0, max: 400, noNaN: true }),
      shift: edge,
      anchor: fc.constantFrom(0, 0.5, 1),
    })
    .map(({ at, own, shift, anchor }) => ({
      from: at,
      to: at,
      before: shift - anchor * own,
      after: shift - anchor * own + own,
    })),
  fc.tuple(spot, spot, edge).map(([a, b, shift]) => ({
    from: Math.min(a, b),
    to: Math.max(a, b),
    before: shift,
    after: shift,
  })),
  fc.record({ from: spot, to: spot, before: edge, after: edge }),
)

const same = (left: PlotArea, right: PlotArea) => Object.is(left.start, right.start) && Object.is(left.size, right.size)

describe("plot fit compares only marks that can set the plot's size", () => {
  it("gives the same start and size, to the bit, as comparing every pair", () => {
    fc.assert(
      fc.property(fc.array(reach, { maxLength: 60 }), room, (reaches, given) =>
        same(plotFit(reaches, given), everyPair(reaches, given)),
      ),
      { numRuns: 4_000 },
    )
  })

  it("gives the same answer on many marks that share a few spots and sizes", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            at: fc.constantFrom(...spots),
            own: fc.constantFrom(0, 10, 24, 40),
            shift: fc.constantFrom(0, -8, 16),
            anchor: fc.constantFrom(0, 0.5, 1),
          }),
          { minLength: 100, maxLength: 400 },
        ),
        room,
        (marks, given) => {
          const reaches = marks.map(({ at, own, shift, anchor }) => ({
            from: at,
            to: at,
            before: shift - anchor * own,
            after: shift - anchor * own + own,
          }))
          return same(plotFit(reaches, given), everyPair(reaches, given))
        },
      ),
      { numRuns: 300 },
    )
  })

  it("reads each of 4,000 marks at different spots a few times, not once for every other mark", () => {
    const count = 4_000
    let reads = 0
    const reaches = Array.from({ length: count }, (_, at) => {
      const spot = (at + 0.5) / count
      const own = 20 + (at % 7)
      return {
        get from() {
          reads += 1
          return spot
        },
        get to() {
          reads += 1
          return spot
        },
        before: -own / 2,
        after: own / 2,
      }
    })
    expect(plotFit(reaches, 1720).size).toBeGreaterThan(0)
    expect(reads).toBeLessThan(count * 50)
  })

  it("compares at most plotPairs pairs when every mark reaches past every later one", () => {
    const count = 4_990
    let reads = 0
    const reaches = Array.from({ length: count }, (_, at) => ({
      from: (at + 0.5) / count,
      to: (at + 0.5) / count,
      get before() {
        reads += 1
        return -(at + 1) * 0.25
      },
      after: (count - at) * 0.25,
    }))
    expect(plotFit(reaches, 1720).size).toBeGreaterThan(0)
    expect(reads).toBeLessThan(count * 4 + plotPairs * 2)
  })
})
