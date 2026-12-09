import { describe, expect, it } from "vitest"

import { type Card, type CardsRead, cities, facts } from "./deck.ts"

const card = (city: string, fill = "accent1", block: string | null = "deck/office-card"): Card => ({
  words: [city, "120 people"],
  fill,
  ...(block === null ? {} : { block }),
})

const done: CardsRead = { decks: 1, slides: cities.map((city) => [card(city)]) }

const missing = (read: CardsRead) =>
  Object.entries(facts).flatMap(([name, fact]) => (fact(read) === undefined ? [] : [name]))

describe("the shared-card deck checks", () => {
  it("pass five cards drawn from one saved block, each on accent1", () => {
    expect(missing(done)).toEqual([])
  })

  it("fail a card the change missed, and name its city", () => {
    const read = { ...done, slides: done.slides.with(2, [card("Berlin", "background")]) }
    expect(missing(read)).toEqual(["the change reached all five"])
    expect(facts["the change reached all five"]!(read)).toBe("the card is not on accent1 for: Berlin")
  })

  it("fail five matching cards drawn by hand, which pass every other check", () => {
    expect(missing({ ...done, slides: cities.map((city) => [card(city, "accent1", null)]) })).toEqual([
      "one saved design",
    ])
  })

  it("fail a slide whose card names another city, or a deck of the wrong size", () => {
    expect(missing({ decks: 2, slides: [[card("Rome")], ...done.slides.slice(1, 4)] })).toEqual([
      "one deck",
      "five slides",
      "a card on each slide",
      "the change reached all five",
      "one saved design",
    ])
  })
})
