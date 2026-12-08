import { describe, expect, it } from "vitest"

import findWords from "./find-words.json" with { type: "json" }
import { findIndex, findUnits, wordsOf } from "./find.js"

describe("find's index", () => {
  it("gives every unit a line on what it is for and words beyond its name", () => {
    const bare = findIndex()
      .units.filter(({ unit, weights }) => {
        const named = new Set(wordsOf(unit.name))
        return unit.for.trim() === "" || [...weights.keys()].every((word) => named.has(word))
      })
      .map(({ unit }) => `${unit.kind} ${unit.name}`)
    expect(bare).toEqual([])
  })

  it("fits every unit alone in a find answer", () => {
    const large = findIndex()
      .units.filter(({ unit }) => Buffer.byteLength(JSON.stringify(unit)) > 4_000)
      .map(({ unit }) => unit.name)
    expect(large).toEqual([])
  })

  it("keeps each synonym one word, pointing at words the catalog holds", () => {
    const { rarity } = findIndex()
    const dead = Object.entries(findWords.synonyms).flatMap(([word, meant]) =>
      meant.flatMap(wordsOf).some((each) => !rarity.has(each)) || wordsOf(word).join() !== word ? [word] : [],
    )
    expect(dead).toEqual([])
  })

  it("answers the same order every time", () => {
    const once = findUnits("compare two options side by side").map((unit) => unit.name)
    expect(findUnits("compare two options side by side").map((unit) => unit.name)).toEqual(once)
  })
})
