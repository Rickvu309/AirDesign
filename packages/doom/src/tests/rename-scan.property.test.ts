import fc from "fast-check"
import { expect, it } from "vitest"

import { renamedBy } from "../history/index.js"

const builtFromLabels = (renames: readonly (readonly [string, string])[]) => {
  const pairs = new Map(renames)
  const labels = [...pairs.keys()]
    .sort((a, b) => b.length - a.length)
    .map((label) => label.replace(/[.+?^${}()|[\]\\*]/g, "\\$&"))
  const words = new RegExp(`(?<![\\p{L}\\p{N}])(?:${labels.join("|")})(?![\\p{L}\\p{N}])`, "gu")
  return (name: string) => name.replace(words, (label) => pairs.get(label) ?? label)
}

const piece = fc.constantFrom(
  "Revenue",
  "Rev",
  "Q1",
  "1",
  "a",
  " ",
  "-",
  ".",
  "(",
  "é",
  "\u{1F600}",
  "\ud800",
  "\ud83d",
  "日本",
  "",
)
const text = fc.array(piece, { maxLength: 8 }).map((parts) => parts.join(""))

it(
  "renames labels where they stand as whole words, as the pattern built from the labels did",
  { timeout: 60_000 },
  () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            text.filter((label) => label !== ""),
            text,
          ),
          { minLength: 1, maxLength: 4 },
        ),
        text,
        (renames, name) => {
          expect(renamedBy(renames)(name)).toBe(builtFromLabels(renames)(name))
        },
      ),
      { numRuns: 3_000 },
    )
  },
)

it("renames a label in a name of 100,000 characters in linear time", () => {
  const rename = renamedBy([
    ["Revenue", "Sales"],
    ["Rev", "R"],
  ])
  const name = `${"Revenue ".repeat(12_500)}x`
  expect(rename(name)).toBe(`${"Sales ".repeat(12_500)}x`)
})
