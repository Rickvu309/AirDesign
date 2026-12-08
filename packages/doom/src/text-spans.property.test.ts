import fc from "fast-check"
import { expect, it } from "vitest"
import { readText } from "./model/text.js"

const character = fc.constantFrom("a", "Z", " ", "\n", "é", "字", "😀", "👍🏽", "𝔸")

const isHigh = (unit: number) => unit >= 0xd800 && unit <= 0xdbff

function reads(raw: unknown): boolean {
  try {
    readText(raw)
    return true
  } catch {
    return false
  }
}

it("reads a text only when its span ends rise, finish at its end and never split a character", () => {
  fc.assert(
    fc.property(
      fc.array(character, { minLength: 1, maxLength: 12 }).map((each) => each.join("")),
      fc.uniqueArray(fc.nat(30), { maxLength: 6 }),
      fc.constantFrom("sorted", "sorted", "sorted", "as drawn"),
      (chars, picked, order) => {
        const drawn = picked.map((end) => end % (chars.length + 2))
        const sorted = [...new Set([...drawn.filter((end) => end > 0 && end < chars.length), chars.length])].toSorted(
          (one, two) => one - two,
        )
        const ends = order === "sorted" ? sorted : drawn
        const raw = {
          chars,
          spans: ends.map((end) => ({ end })),
          paras: chars.split("\n").map(() => ({})),
          style: "body",
          resize: "fixed",
          alignV: "top",
        }
        const rising = ends.every((end, at) => end > (at === 0 ? 0 : ends[at - 1]!))
        const whole = ends.every((end) => end <= chars.length && !isHigh(chars.charCodeAt(end - 1)))
        const finished = ends.length === 0 || ends.at(-1) === chars.length
        expect(reads(raw)).toBe(rising && whole && finished)
      },
    ),
    { numRuns: 500 },
  )
})
