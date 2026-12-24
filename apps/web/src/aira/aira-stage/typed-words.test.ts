import { expect, test } from "vitest"
import { readTyped } from "./typed-words"

const field = { x: 10, bottom: 100, width: 100, lineHeight: 20 }
const read = (text: string) => readTyped(text, field, (each) => Array.from(each).length * 10)

test("each word sits where the box draws it, and the caret stands after the last one", () => {
  const { words, caret } = read("ab cd")
  expect(words).toEqual([
    { text: "ab", x: 20, y: 90, width: 20 },
    { text: "cd", x: 50, y: 90, width: 20 },
  ])
  expect(caret).toBe(60)
})

test("a word past the edge wraps, and the line above stands one line higher", () => {
  const { words, caret } = read("abcdef ghijk")
  expect(words.map(({ y }) => y)).toEqual([70, 90])
  expect(caret).toBe(60)
})

test("a typed line break starts a new line and only that line is read", () => {
  expect(read("first line\nab").words.map(({ text }) => text)).toEqual(["ab"])
})

test("text with no spaces leaves in pieces, and a long request keeps its last nine", () => {
  expect(read("a".repeat(20)).words.map(({ text }) => text.length)).toEqual([8, 8, 4])
  expect(read(Array.from({ length: 30 }, (_, index) => String(index)).join(" ")).words).toHaveLength(9)
})

test("an empty box has no words and the caret at its start", () => {
  expect(read("")).toEqual({ words: [], caret: 10 })
})
