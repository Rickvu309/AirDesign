import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"
import { fontShelf, shelfFolder } from "../../../../tooling/pdf/font-shelf.mjs"
import { FontSource } from "./font-source.js"
import { printGlyphs } from "./testing/print-glyphs.js"

const file = join(import.meta.dirname, "../../../../packages/taste/files/fonts/print-glyphs.json")
const fonts = new FontSource(fontShelf(shelfFolder), async (url) => {
  throw new Error(`Missing offline font asset ${String(url)}`)
})

it("keeps the outlines studio prints draw equal to the served fonts", { timeout: 600_000 }, async () => {
  const made = await printGlyphs(fonts)
  expect(JSON.stringify(made)).not.toMatch(/source|geist/i)
  if (process.env.PRINT_GLYPHS_WRITE === "1")
    writeFileSync(
      file,
      `${JSON.stringify(made).replace(/[^ -~]/gu, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`)}\n`,
    )
  expect(
    JSON.parse(readFileSync(file, "utf8")),
    "packages/taste/files/fonts/print-glyphs.json is stale: run PRINT_GLYPHS_WRITE=1 pnpm test:unit apps/api/src/platform/print-glyphs.test.ts",
  ).toEqual(made)
})
