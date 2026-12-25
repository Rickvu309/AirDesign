import { expect, it } from "vitest"

import { losesColor } from "./subset.js"

function fontWith(...tags: readonly string[]): Uint8Array {
  const bytes = Buffer.alloc(12 + 16 * tags.length)
  bytes.writeUInt16BE(tags.length, 4)
  for (const [at, tag] of tags.entries()) bytes.write(tag, 12 + 16 * at)
  return bytes
}

it.each(["COLR", "SVG ", "CBDT", "sbix"])("says a font with a %s table loses its colors in the PDF", (tag) => {
  expect(losesColor(fontWith("glyf", tag, "head"))).toBe(true)
})

it("says a font of plain outlines keeps its look in the PDF", () => {
  expect(losesColor(fontWith("glyf", "GSUB", "head"))).toBe(false)
})
