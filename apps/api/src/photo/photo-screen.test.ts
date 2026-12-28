import { describe, expect, it, vi } from "vitest"

import { Ahead } from "./photo-ahead.js"
import { isSaid, isScreen, screenName } from "./photo-screen.js"

const line = (text: string, y: number, h: number, sure = true) => ({ text, sure, box: { x: 0, y, w: 90, h } })

describe("the name of a screenshot", () => {
  it.each([
    ["its headline", [line("Kite", 4, 26), line("Orders today", 60, 48), line("Sign in", 8, 20)], "Orders today"],
    ["the name of the app when nothing stands out", [line("Rotafold", 40, 49), line("Dee", 600, 48)], "Rotafold"],
    ["no line the reader is unsure of", [line("Week of", 80, 70, false), line("Rotafold", 40, 49)], "Rotafold"],
    ["no number", [line("18,450", 60, 90), line("Revenue", 40, 30)], "Revenue"],
    ["no code", [line("import { a } from b;", 60, 90), line("Tidy the button", 40, 30)], "Tidy the button"],
    [
      "whole words of a long line",
      [line("Financial infrastructure to grow your revenue.", 40, 40)],
      "Financial infrastructure to grow",
    ],
  ])("is %s", (_, lines, name) => {
    expect(screenName(lines)).toBe(name)
  })

  it("stays open for a Vietnamese screen, whose marks the reader can miss", () => {
    expect(screenName([line("Đơn hàng", 10, 40), line("Hôm nay", 60, 30), line("Doanh thu", 90, 50)])).toBeNull()
  })

  it("stays open without words", () => {
    expect(screenName([])).toBeNull()
  })
})

it.each([
  ["words from top to bottom is a screen", [10, 200, 380], true],
  ["one or two lines is none", [10, 380], false],
  ["a label's lines close together is none", [150, 180, 210, 235], false],
])("a picture with %s", (_, tops, screen) => {
  const words = tops.map((y) => line("Orders", y, 20, false))
  expect(isScreen({ width: 600, height: 400, words })).toBe(screen)
})

describe("a split made ahead", () => {
  const layers = [
    { kind: "shape" },
    { kind: "words", text: "Orders today\nand tomorrow" },
    { kind: "picture", text: "New" },
    { kind: "words", text: "order" },
    { kind: "picture" },
  ]
  it.each([
    ["every line as it was read", ["Orders today", "and tomorrow", "New", "order"], true],
    ["lines that hold several parts", ["Orders today", "and tomorrow", "New order"], true],
    ["another word", ["Orders today", "and tomorrow", "New orders"], false],
    ["a line nobody read", ["Orders today", "and tomorrow", "New order", "Stock"], false],
    ["a word the reader ran together", ["Orders today", "and to morrow", "New order"], false],
    ["fewer lines than were read", ["Orders today", "and tomorrow"], false],
  ])("is right for %s: %s gives %s", (_, words, right) => {
    expect(isSaid(layers, words)).toBe(right)
  })

  it("is not enough when a word in it was unsure", () => {
    expect(isSaid([{ kind: "picture", text: "New", unsure: true }], ["New"])).toBe(false)
  })
})

describe("work ahead", () => {
  const guessing = () => {
    const ahead = new Ahead(0)
    const made: string[] = []
    const guess = (key: string, answers: readonly boolean[] = [true], by = "one") => {
      const left = [...answers]
      ahead.after({ key, by, make: async () => (made.push(key), left.shift()!) })
    }
    const all = (...keys: readonly string[]) => vi.waitFor(() => expect(made).toEqual(keys))
    return { ahead, made, guess, all }
  }

  it("waits until nobody waits for a name, whoever asks", async () => {
    const { ahead, made, guess, all } = guessing()
    let read = (_: string) => {}
    const slow = ahead.first("one", () => new Promise<string>((resolve) => (read = resolve)))
    guess("split")
    expect(await ahead.first("two", async () => "two")).toBe("two")
    expect(made).toEqual([])
    read("one")
    expect(await slow).toBe("one")
    await all("split")
  })

  it("is made once for a picture, and tried again after a real ask took its place, three times at most", async () => {
    const { guess, all } = guessing()
    guess("a", [false, true])
    guess("a")
    guess("b", [false, false, false, false])
    await all("a", "b", "a", "b", "b")
    guess("b")
    await all("a", "b", "a", "b", "b", "b")
  })

  it("leaves room for others when one account asks for much", async () => {
    const { guess, all } = guessing()
    const many = Array.from({ length: 10 }, (_, at) => `one ${String(at)}`)
    for (const key of many) guess(key)
    guess("theirs", [true], "two")
    await all(...many.slice(0, 6), "theirs")
  })
})
