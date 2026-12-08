import { describe, expect, it } from "vitest"

import { type BlocksRead, facts } from "./deck.ts"

const done: BlocksRead = {
  decks: 1,
  slides: [["funnel"], ["org-chart"], ["swot"], ["waterfall"], ["risk-matrix"]],
}

const missing = (read: BlocksRead) =>
  Object.entries(facts).flatMap(([name, fact]) => (fact(read) === undefined ? [] : [name]))

describe("the five-asks deck checks", () => {
  it("pass a deck with the asked block on each slide", () => {
    expect(missing(done)).toEqual([])
  })

  it("fail a slide that holds another block or none", () => {
    expect(missing({ ...done, slides: [["sankey"], ["org-chart"], [], ["waterfall"], ["risk-matrix"]] })).toEqual([
      "slide 1 funnel",
      "slide 3 swot",
    ])
  })

  it("pass a slide that holds the asked block beside another", () => {
    expect(missing({ ...done, slides: [["funnel", "list"], ...done.slides.slice(1)] })).toEqual([])
  })

  it("say which block a failed slide holds", () => {
    expect(facts["slide 4 waterfall"]!({ ...done, slides: done.slides.with(3, ["bar"]) })).toBe(
      "slide 4 holds bar, not waterfall",
    )
  })

  it("fail the wrong count of decks or slides", () => {
    expect(missing({ decks: 2, slides: done.slides.slice(0, 4) })).toEqual([
      "one deck",
      "five slides",
      "slide 5 risk-matrix",
    ])
  })
})
