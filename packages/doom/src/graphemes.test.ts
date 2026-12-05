import { expect, it } from "vitest"
import { fontSamples } from "./graphemes.js"

const sampled = (texts: readonly string[]) => {
  const { chars, pairs } = fontSamples(texts)
  return { chars: [...chars], pairs: [...pairs.keys()] }
}

it("samples each grapheme and each neighbouring pair in reading order, and the same again from memory", () => {
  const texts = ["abab", "ba", "co­op", "é"]
  const first = sampled(texts)
  expect(first).toEqual({
    chars: ["a", "b", "c", "o", "­", "‐", "-", "p", "é"],
    pairs: ["ab", "ba", "co", "oo", "op"],
  })
  expect(sampled(texts)).toEqual(first)
})
