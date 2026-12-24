import { expect, it } from "vitest"
import { heardWords } from "@/daydream/heard"

const words = (text: string, finished = true) => heardWords(text, finished).map(({ word }) => word)
const families = (text: string) => heardWords(text, true).map(({ family }) => family)

it("hears the words that carry the request and skips the small ones", () => {
  expect(words("Make a deck about our launch plan and the budget")).toEqual(["launch", "plan", "budget"])
})

it("waits for a word still being typed", () => {
  expect(words("our la", false)).toEqual([])
  expect(words("our la ", false)).toEqual(["la"])
})

it("draws each figure once, then sets the word in type", () => {
  const [first, second] = families("team team")
  expect(first).toBe("seats")
  expect(second).toBe("type")
})

it("hears languages that write no spaces, and money and shares", () => {
  expect(words("发布计划")).toEqual(["发布", "计划"])
  expect(words("$4.2m and 87%")).toEqual(["$4.2m", "87%"])
  expect(families("$4.2m and 87%")).toEqual(["number", "number"])
  expect(words("🎉 ??? ...")).toEqual([])
})

it("shortens an endless word before it is drawn", () => {
  expect(words("a".repeat(5000))).toEqual([`${"a".repeat(24)}…`])
})
