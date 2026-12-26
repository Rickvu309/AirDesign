import { expect, it } from "vitest"
import type { Desc } from "./control-desc"
import { seedOf } from "./control-seed"

it("starts a number at its own seed, in a list too, and spreads one without a seed", () => {
  const whole = { kind: "number", unit: "fraction", min: 0, max: 100_000 } as const
  const item: Desc = { kind: "record", fields: { pos: whole, opacity: { ...whole, seed: 100_000 } } }
  expect(seedOf({ kind: "list", item, min: 2, max: 10 }, { var: "accent1" })).toEqual([
    { pos: 0, opacity: 100_000 },
    { pos: 100_000, opacity: 100_000 },
  ])
})
