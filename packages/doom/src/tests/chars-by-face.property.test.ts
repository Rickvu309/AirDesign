import fc from "fast-check"
import { expect, it } from "vitest"

import { charsByFace, fontFace, textLooks } from "../layout/index.js"
import { graphemes, textFromMarkdown, type Text } from "../model/index.js"
import { testTheme } from "../testing/theme.js"

const everyLetter = (text: Text) => {
  const looks = textLooks(text, testTheme)
  const found = new Map<string, Set<string>>()
  let run = 0
  for (const { segment, index } of graphemes(text.chars)) {
    while (text.spans[run] !== undefined && index >= text.spans[run]!.end) run += 1
    if (segment === "\n") continue
    const look = looks[run] ?? looks[looks.length - 1]!
    const face = fontFace(look.font, look.bold, look.italic)
    let chars = found.get(face)
    if (chars === undefined) found.set(face, (chars = new Set()))
    chars.add(segment.normalize("NFC"))
    if (text.overflow === "ellipsis") chars.add("…")
  }
  return found
}

const marks = ["a", "B", " ", "\n", "**", "_", "é", "é", "見", "👍🏽", "1", "Å", "Å", "ﬁ", "-", "\t"]

it("finds the letters of each face exactly as reading each letter's own look would", () => {
  fc.assert(
    fc.property(fc.array(fc.constantFrom(...marks), { maxLength: 60 }), fc.boolean(), (parts, ellipsis) => {
      const read = textFromMarkdown(parts.join(""), "body")
      const text: Text = ellipsis ? { ...read, overflow: "ellipsis" } : read
      expect(charsByFace(text, testTheme)).toEqual(everyLetter(text))
    }),
    { numRuns: 3_000, seed: 3280 },
  )
})
