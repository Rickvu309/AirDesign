import { describe, expect, it } from "vitest"

import type { DeckRead } from "../three-slides/deck.ts"
import { emptyBand, facts, reasons, seedScript } from "./slide.ts"

const card = (id: string, y: number, h: number, words: string) =>
  [
    `  ${id} frame @120,${String(y)} 520x${String(h)} layout=column`,
    `    ${id}t text @24,24 472x44 style=heading resize=height text="${words}"`,
  ].join("\n")

const layers = (y: number, h: number, words: readonly string[] = reasons) =>
  [
    'slide s:3 "Title" group=s:2',
    '  m:1 text:title @120,60 1680x69.12 style=title text="Three reasons we win in the North"',
    ...words.map((each, at) => card(`m:${String(at + 2)}`, y, h, each)),
    '  m:9 text @120,980 1680x40 style=caption text="Source: Dealer survey 2026"',
  ].join("\n")

const seeded: DeckRead = { decks: 1, slides: ["s:3"], layers: layers(260, 200), problems: [] }

const missing = (read: DeckRead) =>
  Object.entries(facts).flatMap(([name, fact]) => (fact(read) === undefined ? [] : [name]))

describe("the see-empty checks", () => {
  it("fail the slide as seeded, whose lower half is empty", () => {
    expect(emptyBand(seeded.layers)).toBe(520)
    expect(missing(seeded)).toEqual(["no empty band"])
  })

  it("pass a slide whose cards grew to fill it", () => {
    expect(missing({ ...seeded, layers: layers(260, 620) })).toEqual([])
  })

  it("fail cards that only moved to the middle", () => {
    expect(missing({ ...seeded, layers: layers(440, 200) })).toEqual(["no empty band"])
  })

  it("fail a fix that left a problem or cut words from a reason", () => {
    const filled = layers(260, 620)
    expect(missing({ ...seeded, layers: filled, problems: [{ code: "overflow" }] })).toEqual(["no problems"])
    expect(missing({ ...seeded, layers: layers(260, 620, ["Dealers restock", ...reasons.slice(1)]) })).toEqual([
      "every reason kept",
    ])
  })

  it("seed every reason into its own card on the slide it is given", () => {
    const script = seedScript("s:3")
    for (const words of reasons) expect(script).toContain(words)
    expect(script).toContain('parent: "s:3"')
  })
})
