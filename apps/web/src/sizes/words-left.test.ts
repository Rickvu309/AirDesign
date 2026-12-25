import { expect, it } from "vitest"
import { wordsNote } from "./words-left"

const words = (...held: readonly (readonly [string, string])[]) => new Map(held)
const first = words(["a", "60 hours\nof nothing."], ["b", "$149"], ["c", "Made in Hue"])

it("says all the words are there however the lines break", () => {
  expect(wordsNote(first, words(["a", "60 hours of nothing."], ["b", "$149"], ["c", "Made in Hue"]))).toEqual({
    kind: "same",
  })
})

it("names the first words a size left out, and counts the rest", () => {
  expect(wordsNote(first, words(["b", "$149"]))).toEqual({ kind: "left", words: "60 hours of nothing.", more: 1 })
})

it("says the words changed when a layer stayed and its words did not", () => {
  expect(wordsNote(first, words(["a", "60 quiet hours"], ["b", "$149"], ["c", "Made in Hue"]))).toEqual({
    kind: "changed",
  })
})

it("does not call words left out when they moved into another layer", () => {
  expect(wordsNote(first, words(["x", "60 hours of nothing. $149 Made in Hue"]))).toEqual({ kind: "same" })
})
