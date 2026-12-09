import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { type BlocksRead, facts } from "./deck.ts"

const done: BlocksRead = {
  decks: 1,
  slides: [["bar"], ["tiers"], ["scatter"], ["pie"], ["swimlane-flow"]],
}

const missing = (read: BlocksRead) =>
  Object.entries(facts).flatMap(([name, fact]) => (fact(read) === undefined ? [] : [name]))

describe("the five-asks deck checks", () => {
  it("pass a deck with the asked block on each slide", () => {
    expect(missing(done)).toEqual([])
  })

  it("fail a slide that holds another block or none", () => {
    expect(missing({ ...done, slides: [["value-map"], ["tiers"], [], ["pie"], ["swimlane-flow"]] })).toEqual([
      "slide 1 regions",
      "slide 3 spend and sign-ups",
    ])
  })

  it("pass a slide that holds the asked block beside another, or another block a designer would take", () => {
    expect(missing({ ...done, slides: [["bar", "list"], ...done.slides.slice(1)] })).toEqual([])
    expect(missing({ ...done, slides: done.slides.with(3, ["treemap"]) })).toEqual([])
  })

  it("say which block a failed slide holds", () => {
    expect(facts["slide 4 cloud bill"]!({ ...done, slides: done.slides.with(3, ["bar"]) })).toBe(
      "slide 4 holds bar, not pie or treemap or composition-bar",
    )
  })

  it("fail the wrong count of decks or slides", () => {
    expect(missing({ decks: 2, slides: done.slides.slice(0, 4) })).toEqual([
      "one deck",
      "five slides",
      "slide 5 handoffs",
    ])
  })

  it("give slide 3 enough markets for a scatter, which takes eight or more", () => {
    const { prompt } = JSON.parse(readFileSync(path.join(import.meta.dirname, "task.json"), "utf8")) as {
      prompt: string
    }
    const slide3 = /Slide 3: ([^]*?) Slide 4:/.exec(prompt)?.[1] ?? ""
    expect(slide3.match(/\$\d+k and [\d,]+/g)?.length).toBeGreaterThanOrEqual(8)
  })
})
