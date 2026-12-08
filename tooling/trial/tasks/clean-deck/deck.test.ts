import { describe, expect, it } from "vitest"

import { facts, type DeckRead } from "./deck.ts"

const clean: DeckRead = { decks: 1, slides: 3, unmeasured: 0, problems: [] }

const missing = (read: DeckRead) =>
  Object.entries(facts).flatMap(([name, fact]) => (fact(read) === undefined ? [] : [name]))

describe("the clean-deck checks", () => {
  it("pass one deck of three slides with no problem on any slide", () => {
    expect(missing(clean)).toEqual([])
  })

  it("fail a deck with a problem on a slide, and say the problem", () => {
    const faulty = { ...clean, problems: [{ code: "broken-word", note: "breaks across two lines." }] }
    expect(missing(faulty)).toEqual(["a clean deck"])
    expect(facts["a clean deck"]!(faulty)).toContain("broken-word: breaks across two lines.")
  })

  it("fail a deck with a slide that went unmeasured, though it lists no problem", () => {
    expect(missing({ ...clean, unmeasured: 1 })).toEqual(["a clean deck"])
  })

  it("fail the wrong count of decks or slides", () => {
    expect(missing({ ...clean, decks: 2, slides: 4 })).toEqual(["one deck", "three slides"])
  })
})
