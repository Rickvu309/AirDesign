import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const pages = ["sign-in.astro", "sign-in/check.astro", "sign-in/expired.astro", "sign-in/elsewhere.astro"]

function source(page: string): string {
  return readFileSync(new URL(`../pages/${page}`, import.meta.url), "utf8")
}

describe("sign-in pages", () => {
  it.each(pages)("%s sits on the canvas in a 440 px column under a 40 px mark and a 26 px heading", (page) => {
    const text = source(page)
    expect(text).toContain("bg-canvas")
    expect(text).toContain("max-w-[440px]")
    expect(text).toContain("<AirdesignMark size={40} />")
    expect(text).toContain("text-[26px]")
  })

  it.each(["sign-in/expired.astro", "sign-in/elsewhere.astro"])(
    "keeps %s free of blame and says what to do",
    (page) => {
      const text = source(page)
      expect(text).toContain("Get a new link")
      expect(text).not.toMatch(/oops|sorry|invalid|your fault/i)
    },
  )
})
