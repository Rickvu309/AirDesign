import { expect, it } from "vitest"

import { truthTally } from "./truth-tally.js"

it("counts each truth, kind and block once per minute, a misnamed picture under its store, and starts again after a drain", () => {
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

it("keeps at most 64 different counts a minute, so a storm of kinds cannot grow it", () => {
  const tally = truthTally("folder")
  tally.broken(
    Array.from({ length: 200 }, (_, at) => ({
      invariant: "numbers-follow-data",
      kind: "printed",
      block: `b${String(at)}`,
    })),
  )
  tally.broken([{ invariant: "numbers-follow-data", kind: "printed", block: "b0" }])
  const drained = tally.drain()
  expect(drained).toHaveLength(64)
  expect(drained[0]).toEqual({ invariant: "numbers-follow-data", kind: "printed", block: "b0", count: 2 })
})
