import { describe, expect, it } from "vitest"

import { graphemeCount, placeholderMaker } from "../redact/placeholder-words.js"
import { seededDraw, testVocabulary } from "../testing/placeholder-vocabulary.js"

const placeholderWords = (chars: string, seed = 1) => placeholderMaker(testVocabulary, seededDraw(seed))(chars)

describe("placeholder words", () => {
  it("keeps grapheme count, digit count, number format and case", () => {
    const made = placeholderWords("ARR grew 214% to $18.4M")
    expect(graphemeCount(made)).toBe(graphemeCount("ARR grew 214% to $18.4M"))
    expect(made.replace(/\d/g, "9")).toMatch(/^[A-Z]{3} [a-z]{4} 999% [a-z]{2} \$99\.9[A-Z]$/)
    expect(made).not.toContain("214")
  })

  it("keeps scripts and surrogate pairs whole", () => {
    const made = placeholderWords("🚀 𠮷野家と提携")
    expect(graphemeCount(made)).toBe(graphemeCount("🚀 𠮷野家と提携"))
    expect(made).toMatch(/^(⭐|✅|📈|💡|🎯|🚀) /u)
    expect(made).not.toContain("𠮷")
    expect(() => encodeURIComponent(made)).not.toThrow()
  })

  it("replaces a word with a different one of the same length", () => {
    expect(placeholderWords("plan")).not.toBe("plan")
    expect(placeholderWords("Hoàng Phát")).toMatch(/^[A-Z][a-z]{4} [A-Z][a-z]{3}$/)
  })

  it("keeps a unit or period letter that touches a number, and changes the number", () => {
    for (const [chars, kept] of [
      ["$18.4M", /^\$\d\d\.\dM$/],
      ["Q1 2026", /^Q\d \d{4}$/],
      ["3x faster", /^\dx [a-z]{6}$/],
      ["FY24 plan", /^FY\d\d [a-z]{4}$/],
      ["10K and 5%", /^\d\dK [a-z]{3} \d%$/],
    ] as const) {
      const placed = placeholderWords(chars)
      expect(placed).toMatch(kept)
      expect(placed).not.toBe(chars)
    }
  })
})

describe("placeholder digits and numerals", () => {
  it("draws every digit from the random source, never from the source digits or the layer", () => {
    const make = (chars: string) => placeholderMaker(testVocabulary, seededDraw(3))(chars)
    expect(make("$18.4M in 2026")).toBe(make("$93.7M in 1111"))
    expect(make("$18.4M in 2026")).not.toBe(placeholderMaker(testVocabulary, seededDraw(4))("$18.4M in 2026"))
  })

  it("replaces numerals of every script and letters beside a number that are not a unit", () => {
    const made = placeholderWords("½ ² Ⅻ ٣٤ JP5 Q1 FY24 3x 7bn")
    expect(made).not.toMatch(/[½²Ⅻ٣٤]|JP|bn/)
    expect(made).toMatch(/^\d \d \d [٠-٩]{2} [A-Z]{2}\d Q\d FY\d\d \dx \d[a-z]{2}$/)
  })
})
