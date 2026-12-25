import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

it("says on the security page that a deck covers a page file before it uses the word", () => {
  const text = readFileSync(new URL("../pages/security.astro", import.meta.url), "utf8")
  const meaning =
    '<p>On this page, "deck" also means a file made with Air Page, and "slide" also means one page in that file.</p>'
  const said = text.indexOf(meaning)
  expect(said).toBeGreaterThan(-1)
  expect(text.slice(text.indexOf("<h2>"), said)).not.toMatch(/\b(decks?|slides?)\b/i)
})
