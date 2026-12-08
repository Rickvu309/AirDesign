import { describe, expect, it } from "vitest"

import { blockDefinitions } from "./block-names.js"
import { closeOf, type FindKind, findIndex, findScored } from "./find.js"
import afterTuning from "./find-asks/after-tuning.json" with { type: "json" }
import heldOut from "./find-asks/held-out.json" with { type: "json" }
import reviewed from "./find-asks/reviewed.json" with { type: "json" }
import tuned from "./find-asks/tuned.json" with { type: "json" }

type Ask = { readonly ask: string; readonly kind?: string; readonly want: readonly string[] }

const hitsFor = ({ ask, kind }: Ask) => findScored(ask, kind as FindKind | undefined).slice(0, 5)

function placed(asks: readonly Ask[]) {
  const at = asks.map((each) => {
    const names = hitsFor(each)
      .slice(0, 3)
      .map(({ unit }) => unit.name)
    if (each.want.length === 0) return names.length === 0 ? 0 : -1
    return names.findIndex((name) => each.want.includes(name))
  })
  return { first: at.filter((each) => each === 0).length, topThree: at.filter((each) => each >= 0).length }
}

describe("find on asks kept apart", () => {
  it("places the author's tuned asks", () => {
    expect(placed(tuned)).toEqual({ first: 80, topThree: 82 })
  })

  it("places the author's asks written after tuning", () => {
    expect(placed(afterTuning)).toEqual({ first: 17, topThree: 19 })
  })

  it("places the first reviewer's asks", () => {
    expect(placed(reviewed)).toEqual({ first: 49, topThree: 59 })
  })

  it("places the held-out asks no ranking change was tuned on", () => {
    expect(placed(heldOut)).toEqual({ first: 57, topThree: 72 })
  })

  it("puts a unit of the wrong need first with a clear margin only for the asks it names", () => {
    const needs = new Map(
      findIndex().units.map(({ unit }) => [
        unit.name,
        unit.kind === "block" ? blockDefinitions.get(unit.name)!.need : unit.kind,
      ]),
    )
    const sure = [...tuned, ...afterTuning, ...reviewed, ...heldOut].flatMap((each: Ask) => {
      const hits = hitsFor(each)
      const [top] = hits
      if (top === undefined || each.want.length === 0 || closeOf(hits) !== 1) return []
      const wanted = new Set(each.want.map((name) => needs.get(name)))
      return wanted.has(needs.get(top.unit.name)) ? [] : [`${each.ask}: ${top.unit.name}`]
    })
    expect(sure).toEqual([
      "our office locations: weighted-scoring",
      "title slide for a client pitch with their logo: case-card",
      "a look for a board meeting: agenda",
      "how to write a slide title: do-and-dont",
      "make sure the numbers add up: assumptions",
      "our system architecture for the engineering review: glossary",
      "rate candidates for the CTO role on our hiring criteria: radar",
    ])
  })
})
