import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

const terms = readFileSync(new URL("../pages/terms.astro", import.meta.url), "utf8")

it("tells people the weekly amount is 4 dollars of model use", () => {
  expect(terms).toContain("The weekly amount is $4 of model use at Anthropic's list price.")
  expect(terms).not.toContain("The weekly amount is $2")
})
