import { describe, expect, it } from "vitest"
import { readIntent } from "../intents/index.js"
import { readColorFromPaint as readColor } from "../model/index.js"
import { detailOf, finite, object } from "../model/index.js"
import { readWrite } from "../model/index.js"
import { ids, sampleDeck, textOf } from "../testing/sample-deck.js"

const doom = sampleDeck()

describe("words a deck holds are words: no control characters or lone surrogates", () => {
  it("refuses a control character or a lone surrogate in any word a write carries", () => {
    for (const name of ["a\u0000b", "a\u0007b", "a\u001bb", "a\u007fb", "a\ud800b", "a\udc00"])
      expect(readWrite({ node: ids.card, prop: "name", value: name }, doom)).toMatchObject({ refused: "shape" })
    expect(readWrite({ node: ids.title, prop: "text", value: textOf("a\u0000b") }, doom)).toMatchObject({
      refused: "shape",
    })
  })

  it("keeps tabs, line breaks, emoji and every script", () => {
    for (const name of ["Q3\tplan", "one\ntwo", "Revenue 📈", "Doanh thu quý 3", "売上"])
      expect(readWrite({ node: ids.card, prop: "name", value: name }, doom)).toMatchObject({ value: name })
  })

  it("refuses an agent's words with a control character or a lone surrogate", () => {
    expect(readIntent({ op: "update", target: ids.title, text: "a\u0000b" })).toMatchObject({ refused: "shape" })
    expect(readIntent({ op: "update", target: ids.title, name: "a\ud800" })).toMatchObject({ refused: "shape" })
  })
})

const fault = (read: () => unknown) => {
  try {
    read()
  } catch (thrown) {
    return detailOf(thrown)
  }
  return undefined
}

describe("an object reader names the first fault in a fixed order", () => {
  const read = object({ a: finite(0, 1), b: finite(0, 1) }, { c: finite(0, 1), d: finite(0, 1) })

  it("names an unknown key before a missing one", () => {
    expect(fault(() => read({ z: 1 }))).toMatchObject({ field: "z", fault: "unknown" })
  })

  it("names a missing required key before a wrong optional one", () => {
    expect(fault(() => read({ a: 0, d: 5 }))).toMatchObject({ field: "b", fault: "missing" })
  })

  it("reads a key holding undefined as a wrong value, not a missing one", () => {
    expect(fault(() => read({ a: undefined, b: 0 }))).toMatchObject({ field: "a", fault: "form" })
    expect(fault(() => read({ a: 0, b: 0, c: undefined }))).toMatchObject({ field: "c", fault: "form" })
  })

  it("ignores inherited keys and keeps its own key order", () => {
    const given = Object.assign(Object.create({ z: 1 }) as object, { d: 1, b: 0, a: 1 })
    expect(Object.keys(read(given))).toEqual(["a", "b", "d"])
  })

  it("reads a colour as a hex or a variable, naming what was wrong", () => {
    const shout = `#${"AB".repeat(3)}`
    expect(readColor(shout)).toBe(shout.toLowerCase())
    expect(readColor({ var: "accent1", tint: 0.5 })).toEqual({ var: "accent1", tint: 0.5 })
    expect(fault(() => readColor("accent1"))).toEqual({ refused: "shape" })
    expect(fault(() => readColor({ var: "nope" }))).toMatchObject({ field: "var", fault: "form" })
    expect(fault(() => readColor({ var: "accent1", tint: 3 }))).toMatchObject({ field: "tint", fault: "form" })
    expect(fault(() => readColor({}))).toEqual({ refused: "shape" })
    expect(fault(() => readColor(null))).toEqual({ refused: "shape" })
  })
})
