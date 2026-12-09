import { describe, expect, it } from "vitest"
import { facts, type DeckRead } from "./deck.ts"

const done: DeckRead = {
  decks: 1,
  slides: 5,
  style: "editorial",
  values: { "radius.card": 14, "gap.group": 32 },
  wanted: { "radius.card": 14, "part.card.radius": 14, "gap.group": 32 },
  bound: [
    { id: "m:2", field: "radius", name: "radius.card", holds: 14 },
    { id: "m:3", field: "radius", name: "part.card.radius", holds: 14 },
    { id: "m:4", field: "layout.gap", name: "gap.group", holds: 32 },
  ],
}

const missing = (read: DeckRead) =>
  Object.entries(facts).flatMap(([name, fact]) => (fact(read) === undefined ? [] : [name]))

describe("the brand values checks", () => {
  it("pass a five-slide editorial deck whose bound corners and gaps show its own values", () => {
    expect(missing(done)).toEqual([])
  })

  it("fail a deck that wrote the corners on each layer instead of holding them", () => {
    expect(missing({ ...done, values: {} })).toEqual(["the brand's own values"])
  })

  it("fail a deck whose style switch left a bound corner at the old value", () => {
    const left = [...done.bound, { id: "m:9", field: "radius", name: "radius.card", holds: 4 }]
    expect(missing({ ...done, bound: left })).toEqual(["every bound layer follows"])
  })

  it("fail the wrong style, slide count and deck count, and a deck with no bound corner", () => {
    expect(
      missing({
        ...done,
        decks: 2,
        slides: 4,
        style: "consulting",
        bound: done.bound.filter(({ field }) => field !== "radius"),
      }),
    ).toEqual(["one deck", "five slides", "the editorial style", "every bound layer follows"])
  })
})
