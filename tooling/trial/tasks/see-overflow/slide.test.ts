import { describe, expect, it } from "vitest"

import type { DeckRead } from "../three-slides/deck.ts"
import { facts, reasons, seedScript } from "./slide.ts"

const line = (id: string, words: string) => `    ${id} text @24,24 472x120 style=heading resize=height text="${words}"`

const layers = (first: string) =>
  [
    'slide s:3 "Title" group=s:2',
    '  m:1 text:title @120,60 1680x69.12 style=title text="Three reasons we win in the North"',
    "  m:2 frame @120,260 520x220 layout=column",
    line("m:3", first),
    "  m:4 frame @700,260 520x220 layout=column",
    line("m:5", reasons[1]),
    "  m:6 frame @1280,260 520x220 layout=column",
    line("m:7", reasons[2]),
  ].join("\n")

const overflow = { code: "overflow", node: "m:2", note: "m:2: the words it holds need 320 px of height and it has 220" }
const seeded: DeckRead = { decks: 1, slides: ["s:3"], layers: layers(reasons[0]), problems: [overflow] }

const missing = (read: DeckRead) =>
  Object.entries(facts).flatMap(([name, fact]) => (fact(read) === undefined ? [] : [name]))

describe("the see-overflow checks", () => {
  it("fail the slide as seeded, whose first card spills", () => {
    expect(missing(seeded)).toEqual(["no overflow"])
  })

  it("pass a slide whose card grew to hold its words", () => {
    expect(missing({ ...seeded, problems: [] })).toEqual([])
  })

  it("fail a fix that cut words from a reason", () => {
    expect(
      missing({ ...seeded, problems: [], layers: layers("Dealers already carry two of our three lines") }),
    ).toEqual(["every reason kept"])
  })

  it("seed every reason into its own card on the slide it is given", () => {
    const script = seedScript("s:3")
    for (const words of reasons) expect(script).toContain(words)
    expect(script).toContain('parent: "s:3"')
  })
})
