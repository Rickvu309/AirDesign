import fc from "fast-check"
import { expect, it } from "vitest"
import { graphemes } from "./graphemes.js"
import { textFromMarkdown, textToMarkdown } from "./markdown.js"
import { readText, type Para, type Span, type Text } from "./text.js"
import { runSpans, textRuns, wordsWrite } from "./text-writes.js"

const letter = fc.constantFrom("a", "Z", "é", "字", "😀", "👍🏽", "e\u0301")
const character = fc.oneof(letter, fc.constantFrom(" ", "\n", "*", "-", "1", ".", "[", "~"))
const looks = fc.constantFrom<Omit<Span, "end">>(
  {},
  { size: 40 },
  { color: { var: "accent1" } },
  { figures: "tabular" },
  { bold: false },
  { italic: false, tracking: 2 },
)
const paraLooks = fc.constantFrom<Para>({}, { align: "center" }, { spaceBefore: 8, spaceAfter: 8 }, { lineHeight: 1.4 })

const textOf = fc
  .tuple(
    letter,
    fc.array(character, { maxLength: 14 }),
    letter,
    fc.array(fc.tuple(fc.nat(40), looks)),
    fc.array(paraLooks, { maxLength: 6 }),
  )
  .map(([first, middle, last, cuts, paras]): Text => {
    const chars = [first, ...middle, last].join("")
    const bounds = Array.from(graphemes(chars), (part) => part.index + part.segment.length)
    const ends = [...new Set(cuts.map(([at]) => bounds[at % bounds.length]!))].toSorted((one, two) => one - two)
    const spans = [...ends.filter((end) => end < chars.length), chars.length].map((end, at) => ({
      ...cuts[at % Math.max(1, cuts.length)]?.[1],
      end,
    }))
    return {
      chars,
      spans,
      paras: chars.split("\n").map((_, at) => paras[at % Math.max(1, paras.length)] ?? {}),
      style: "body",
      resize: "height",
      alignV: "top",
    }
  })

it("lands a text Doom reads, with exactly the words an agent sent, whatever looks the old words had", () => {
  fc.assert(
    fc.property(textOf, fc.array(character, { maxLength: 16 }), (now, typed) => {
      const markdown = typed.join("")
      const written = wordsWrite(now, markdown)
      expect(() => readText(written)).not.toThrow()
      expect(written.chars).toBe(textFromMarkdown(markdown, "body").chars)
    }),
    { numRuns: 400 },
  )
})

it("changes nothing when an agent sends back the words it read", () => {
  fc.assert(
    fc.property(textOf, (now) => {
      const held = { ...now, spans: runSpans(textRuns(now)) }
      expect(wordsWrite(held, textToMarkdown(held))).toEqual(held)
    }),
    { numRuns: 400 },
  )
})
