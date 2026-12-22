import { describe, expect, it } from "vitest"
import { textFromMarkdown } from "./markdown.js"
import type { Text } from "./text.js"
import { lookWrite, paraWrite, replaceRange, styleWrite } from "./text-writes.js"
import { readText } from "./text.js"

const typed: Text = {
  ...textFromMarkdown("Q3 update", "body"),
  spans: [{ end: 9, size: 32, font: "Inter", bold: true, italic: true }],
}

describe("the text writes a person and an agent share", () => {
  it("makes text the named style whole, dropping the size, font, bold and line height set on it", () => {
    const titled = styleWrite(paraWrite(typed, { lineHeight: 1.4 }), "title")
    expect(titled.style).toBe("title")
    expect(titled.spans).toEqual([{ end: 9, italic: true }])
    expect(titled.paras).toEqual([{}])
  })

  it("sets one look on every word, and none clears the letter case", () => {
    const upper = lookWrite(textFromMarkdown("Q3 update", "body"), { size: 40, case: "upper" })
    expect(upper.spans).toEqual([{ end: 9, size: 40, case: "upper" }])
    expect(lookWrite(upper, { case: "none" }).spans).toEqual([{ end: 9, size: 40 }])
  })
})

const plain = (chars: string): Text => textFromMarkdown(chars, "body")
const valid = (text: Text): Text => readText(text)

describe("replaceRange", () => {
  it("types into plain text and into the middle of it", () => {
    expect(valid(replaceRange(plain("Hello"), 5, 5, "!")).chars).toBe("Hello!")
    expect(valid(replaceRange(plain("Helo"), 2, 2, "l")).chars).toBe("Hello")
  })

  it("deletes and replaces a range", () => {
    expect(valid(replaceRange(plain("Hello world"), 5, 11, "")).chars).toBe("Hello")
    expect(valid(replaceRange(plain("Hello world"), 6, 11, "there")).chars).toBe("Hello there")
  })

  it("gives typed characters the style of the character before them", () => {
    const bold = { ...plain("Hello"), spans: [{ end: 5, bold: true }] }
    const typed = valid(replaceRange(bold, 5, 5, "!"))
    expect(typed.spans).toEqual([{ end: 6, bold: true }])
  })

  it("gives words typed over a selection the style of its first character", () => {
    const styled = { ...plain("Hello world"), spans: [{ end: 6 }, { end: 11, bold: true }] }
    const typed = valid(replaceRange(styled, 6, 11, "all"))
    expect(typed.chars).toBe("Hello all")
    expect(typed.spans).toEqual([{ end: 6 }, { end: 9, bold: true }])
  })

  it("uses the style it is given for new characters", () => {
    const typed = valid(replaceRange(plain("ab"), 2, 2, "c", { italic: true }))
    expect(typed.spans).toEqual([{ end: 2 }, { end: 3, italic: true }])
  })

  it("splits a paragraph on a new line and copies its settings, and joins two when the break goes", () => {
    const list = { ...plain("one"), paras: [{ list: "bullet" as const }] }
    const split = valid(replaceRange(list, 3, 3, "\ntwo"))
    expect(split.paras).toEqual([{ list: "bullet" }, { list: "bullet" }])
    const joined = valid(replaceRange(split, 3, 4, ""))
    expect(joined.chars).toBe("onetwo")
    expect(joined.paras).toEqual([{ list: "bullet" }])
  })

  it("works at the ends and on empty text", () => {
    expect(valid(replaceRange(plain(""), 0, 0, "x")).chars).toBe("x")
    expect(valid(replaceRange(plain("x"), 0, 1, "")).chars).toBe("")
    expect(valid(replaceRange(plain("ab"), 0, 0, "z")).chars).toBe("zab")
  })
})
