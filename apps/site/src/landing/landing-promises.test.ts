import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"

const here = import.meta.dirname
const page = readdirSync(here, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.(astro|ts)$/.test(file) && !file.endsWith(".test.ts"))
  .map((file) => readFileSync(join(here, file), "utf8"))
  .join("\n")

it("offers no PowerPoint import, which the app does not have", () => {
  expect(page).toContain("Clarity is the edge.")
  expect(page).not.toMatch(/import a powerpoint|\.pptx?\b/i)
})

it("says that the brands and numbers in the samples are made up", () => {
  expect(page).toContain("The brands and numbers on this page are made up.")
})
