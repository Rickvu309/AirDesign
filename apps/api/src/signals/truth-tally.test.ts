import { expect, it } from "vitest"

import { truthTally } from "./truth-tally.js"

it("counts each truth and kind once per minute, a misnamed picture under its store, and starts again after a drain", () => {
  const tally = truthTally("r2")
  const printed = { invariant: "numbers-follow-data", kind: "printed", block: "bar" }
  tally.broken([printed, printed])
  tally.misnamed()
  expect(tally.drain()).toEqual([
    { ...printed, count: 2 },
    { invariant: "picture-named", kind: "r2", block: "none", count: 1 },
  ])
  expect(tally.drain()).toEqual([])
})

it("sends one count per truth and kind a minute however many blocks break, named for the first, and at most eight kinds", () => {
  const tally = truthTally("folder")
  tally.broken(
    Array.from({ length: 200 }, (_, at) => ({
      invariant: "numbers-follow-data",
      kind: "printed",
      block: `b${String(at)}`,
    })),
  )
  tally.broken(
    Array.from({ length: 20 }, (_, at) => ({ invariant: "redraw-keeps-hand", kind: `k${String(at)}`, block: "bar" })),
  )
  const drained = tally.drain()
  expect(drained).toHaveLength(8)
  expect(drained[0]).toEqual({ invariant: "numbers-follow-data", kind: "printed", block: "b0", count: 200 })
})
