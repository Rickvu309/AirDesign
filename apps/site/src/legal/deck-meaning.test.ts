import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

const read = (page: string) => readFileSync(new URL(`../pages/${page}.astro`, import.meta.url), "utf8")
const meaning = '"deck" also means a file made with Air Page, and "slide" also means one page in that file.'

it.each([
  ["terms", "In these terms"],
  ["privacy", "In this policy"],
])("says on %s that a deck covers a page file before it uses the word", (page, opening) => {
  const text = read(page)
  const said = text.indexOf(`<p>${opening}, ${meaning}</p>`)
  expect(said).toBeGreaterThan(-1)
  expect(text.slice(text.indexOf("<h2>"), said)).not.toMatch(/\b(decks?|slides?)\b/i)
})

it("promises PowerPoint only for a deck made with Air Deck", () => {
  const terms = read("terms")
  expect(terms).toContain(
    "export them as PDF or PNG files. A deck made with Air Deck also exports as a PowerPoint file.",
  )
  expect(terms).not.toContain("PDF, PNG, or PowerPoint files")
})
