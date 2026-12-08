import { describe, expect, it } from "vitest"

import { type FindKind, findUnits } from "./find.js"
import afterTuning from "./find-asks/after-tuning.json" with { type: "json" }
import heldOut from "./find-asks/held-out.json" with { type: "json" }
import reviewed from "./find-asks/reviewed.json" with { type: "json" }
import tuned from "./find-asks/tuned.json" with { type: "json" }

type Ask = { readonly ask: string; readonly kind?: string; readonly want: readonly string[] }

function placed(asks: readonly Ask[]) {
  const at = asks.map(({ ask, kind, want }) => {
    const names = findUnits(ask, kind as FindKind | undefined)
      .slice(0, 3)
      .map((unit) => unit.name)
    if (want.length === 0) return names.length === 0 ? 0 : -1
    return names.findIndex((name) => want.includes(name))
  })
  return { first: at.filter((each) => each === 0).length, topThree: at.filter((each) => each >= 0).length }
}

describe("find on asks kept apart", () => {
  it("places the author's tuned asks", () => {
    expect(placed(tuned)).toEqual({ first: 74, topThree: 81 })
  })

  it("places the author's asks written after tuning", () => {
    expect(placed(afterTuning)).toEqual({ first: 17, topThree: 19 })
  })

  it("places the first reviewer's asks", () => {
    expect(placed(reviewed)).toEqual({ first: 42, topThree: 52 })
  })

  it("places the held-out asks no ranking change was tuned on", () => {
    expect(placed(heldOut)).toEqual({ first: 40, topThree: 51 })
  })
})
