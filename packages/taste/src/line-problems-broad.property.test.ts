import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import fc from "fast-check"
import { expect, it } from "vitest"

import { lineProblems } from "./line-problems.js"

const opaque = [{ kind: "solid" as const, color: { var: "text" as const } }]
const measure = doom.measureWith({})

const boxOf = fc.record({
  x: fc.integer({ min: 0, max: 1700 }),
  y: fc.integer({ min: 0, max: 900 }),
  w: fc.integer({ min: 4, max: 300 }),
  h: fc.integer({ min: 4, max: 200 }),
  turn: fc.constantFrom(0, 0, 0, 30, 90),
  round: fc.boolean(),
})
const lineOf = fc.record({
  from: fc.integer({ min: 0, max: 40 }),
  to: fc.integer({ min: 0, max: 40 }),
  route: fc.constantFrom("straight", "elbow", "curve"),
  free: fc.boolean(),
  x: fc.integer({ min: 0, max: 1900 }),
  y: fc.integer({ min: 0, max: 1060 }),
})

it(
  "the line checks' box reject finds the same problems in the same order as checking every pair",
  { timeout: 60_000 },
  () => {
    fc.assert(
      fc.property(
        fc.array(boxOf, { minLength: 1, maxLength: 30 }),
        fc.array(lineOf, { maxLength: 30 }),
        (boxes, lines) => {
          const shapes = boxes.map((each, at) => ({
            type: "shape" as const,
            name: `b${String(at)}`,
            props: {
              box: { x: each.x, y: each.y, w: each.w, h: each.h, rotation: each.turn, flipH: false, flipV: false },
              fills: opaque,
              ...(each.round ? { radius: [each.w, each.w, each.w, each.w] } : {}),
            },
          }))
          const connectors = lines.map((line) => ({
            type: "shape" as const,
            props: (ids: Record<string, doom.NodeId>) => {
              const start = ids[`b${String(line.from % boxes.length)}`]!
              const end = ids[`b${String(line.to % boxes.length)}`]!
              return {
                geometry: {
                  kind: "line" as const,
                  start: { node: start, site: "r" as const },
                  end: line.free || end === start ? { x: line.x, y: line.y } : { node: end, site: "l" as const },
                  route: line.route,
                  arrows: ["none", "arrow"] as const,
                },
                strokes: opaque,
              }
            },
          }))
          const grown = doom.doomFromTree({
            theme: testTheme,
            slides: [{ children: [...shapes, ...connectors] as never }],
          })
          const layers = doom.resolveSlide(grown.doom, grown.slides[0]!, measure)
          expect(lineProblems(grown.doom, layers)).toEqual(
            lineProblems(grown.doom, layers, undefined, { everyPair: true }),
          )
        },
      ),
      { numRuns: 150 },
    )
  },
)
