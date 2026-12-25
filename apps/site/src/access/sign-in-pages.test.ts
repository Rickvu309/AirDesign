import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

function source(page: string): string {
  return readFileSync(new URL(`../pages/${page}`, import.meta.url), "utf8")
}

describe("sign-in pages", () => {
  it.each(["sign-in/expired.astro", "sign-in/elsewhere.astro"])(
    "keeps %s free of blame and says what to do",
    (page) => {
      const text = source(page)
      expect(text).toContain("Get a new link")
      expect(text).not.toMatch(/oops|sorry|invalid|your fault/i)
    },
  )
})
