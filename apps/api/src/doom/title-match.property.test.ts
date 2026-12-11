import fc from "fast-check"
import { expect, it } from "vitest"

import { matchedTitles, reachCaps, wordsOf } from "./agent-reach.js"

const searched = (names: readonly string[], written: string, typed: string): readonly string[] => {
  const present = new Set(written.trim().split(" "))
  return names.filter((name) => {
    const title = wordsOf(name)
    const words = title.trim().split(" ")
    if (words.length < 2 || !present.has(words[0]!)) return false
    return written.includes(title) && !typed.includes(title)
  })
}

const pieces = [
  "a",
  "ab",
  "b",
  "Sales",
  "SALES",
  "Ｓａｌｅｓ",
  "kick​off",
  "kickoff",
  "q4",
  "Q4",
  "é",
  "é",
  "東京",
  "-",
  ", ",
  "  ",
  "\n",
  "Board",
  "pay",
]
const phrase = fc.array(fc.constantFrom(...pieces), { minLength: 0, maxLength: 8 }).map((parts) => parts.join(" "))
const glued = fc.array(fc.constantFrom(...pieces), { minLength: 0, maxLength: 6 }).map((parts) => parts.join(""))
const name = fc.oneof(phrase, glued, fc.string({ maxLength: 12 }))

it("finds the same titles as searching the edit's words for each title", () => {
  fc.assert(
    fc.property(
      fc.array(name, { maxLength: 30 }),
      fc.array(fc.oneof(phrase, name), { maxLength: 12 }),
      fc.array(fc.oneof(phrase, name), { maxLength: 4 }),
      (names, writes, says) => {
        const written = wordsOf(writes.join("\n"))
        const typed = wordsOf(says.join("\n"))
        const titles = names.map((each) => ({ name: each }))
        expect(matchedTitles(titles, written, typed).matched.map((each) => each.name)).toEqual(
          searched(names, written, typed),
        )
      },
    ),
    { numRuns: 20_000, seed: 3272 },
  )
})

const words = (count: number, word: (at: number) => string) =>
  Array.from({ length: count }, (_, at) => word(at)).join(" ")

it("reads an edit's words a bounded number of times whatever titles the account holds", () => {
  const edit = 1_000_000
  const cases = [
    { titles: (at: number) => `${words(98, () => "a")} b${String(at)}`, written: () => "a" },
    {
      titles: (at: number) => `a${String(at % 50)} b${String(at)} c`,
      written: (at: number) => `a${String(at % 50)} b${String(at % 7)}`,
    },
    {
      titles: (at: number) => `revenue ${String(at)} growth`,
      written: (at: number) => ["revenue", String(at % 9_000), "growth"][at % 3]!,
    },
  ]
  for (const shape of cases) {
    const titles = Array.from({ length: reachCaps.titles }, (_, at) => ({ name: shape.titles(at) }))
    const said: string[] = []
    let size = 0
    for (let at = 0; size < edit; at += 1) {
      said.push(shape.written(at))
      size += said.at(-1)!.length + 1
    }
    const written = wordsOf(said.join(" "))
    const typed = wordsOf(said.slice(0, 1_000).join(" "))
    const read = written.trim().split(" ").length + typed.trim().split(" ").length
    expect(matchedTitles(titles, written, typed).steps).toBeLessThanOrEqual(2 * read)
  }
})
