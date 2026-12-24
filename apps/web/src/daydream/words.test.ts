import { expect, it } from "vitest"
import { clipped, titleWords } from "@/daydream/words"

it("cuts an endless word short and leaves an ordinary long one whole", () => {
  expect(clipped("a".repeat(5000))).toBe(`${"a".repeat(24)}…`)
  expect(clipped("internationalisation")).toBe("internationalisation")
  expect(clipped("👩‍🚀".repeat(3))).toBe("👩‍🚀👩‍🚀👩‍🚀")
})

it("breaks a sentence written without spaces into words, with its marks kept beside them", () => {
  const words = titleWords("我们的发布计划，和预算。")
  expect(words.length).toBeGreaterThan(3)
  expect(words.join("")).toBe("我们的发布计划，和预算。")
  expect(words.at(-1)).toMatch(/.。$/)
})

it("ends a very long title with an ellipsis", () => {
  const words = titleWords("plan ".repeat(1000))
  expect(words).toHaveLength(26)
  expect(words.at(-1)).toBe("…")
})
