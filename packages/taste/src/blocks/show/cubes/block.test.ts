import type { Props, TreeNode } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, rebuildOf } from "../../../catalog/index.js"
import { formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { ringSteps } from "../../../families/cubes/index.js"

const named = (names: readonly string[]) => names.map((name, at) => [name, at + 1])
const originOf = ({ props }: TreeNode) => (props as Props).origin

describe("the cubes", () => {
  it.each([
    ["bars", {}],
    ["eight bars", { items: named(["North", "South", "East", "West", "Central", "Online", "Partners", "Other"]) }],
    [
      "a bar of nothing",
      {
        items: [
          ["None", 0],
          ["Some", 4],
        ],
      },
    ],
    ["a ring", { shape: "ring" }],
    ["a count", { shape: "part", count: 7, total: 10 }],
    ["a full count", { shape: "part", count: 100, total: 100 }],
    ["a word with accents", { shape: "word", word: "Hà Nội" }],
    ["a picture", { shape: "picture" }],
    ["one cube", { shape: "picture", picture: ["1"] }],
    ["a turned drawing", { turn: 60 }],
  ])("draws %s with no layout problem", (_, props) => {
    const made = drawn("cubes", props)
    expect(made.problems()).toEqual([])
    expect(made.has("Cubes 1")).toBe(true)
    expect(made.has("Shadow")).toBe(true)
  })

  it("prints every value beside its name, whatever the perspective does", () => {
    const made = drawn("cubes", { suffix: "k" })
    for (const name of ["March", "April", "May", "June"]) {
      expect(made.has(`Value: ${name}`)).toBe(true)
      expect(made.has(`Name: ${name}`)).toBe(true)
    }
  })

  it("prints honest shares: a note when rounding leaves a gap, and no part shown as nothing or as all", () => {
    const thirds = drawn("cubes", {
      shape: "ring",
      items: [
        ["A", 1],
        ["B", 1],
        ["C", 1],
      ],
    })
    expect(thirds.has("Note")).toBe(true)
    expect(thirds.problems()).toEqual([])
    const uneven = drawn("cubes", {
      shape: "ring",
      items: [
        ["Big", 999],
        ["Tiny", 2],
      ],
    })
    expect(uneven.text("Part: Big").chars).toContain(">99%")
    expect(uneven.text("Part: Tiny").chars).toContain("<1%")
    expect(uneven.has("Note")).toBe(false)
    for (const values of [
      [4, 206, 206, 206, 378],
      [4, 204, 204, 204, 384],
    ]) {
      const items = values.map((value, at) => [`Part ${String(at)}`, value])
      expect(drawn("cubes", { shape: "ring", items }).text("Note").chars).toContain("may not add up")
    }
  })

  it("draws every ring part above nothing and gives its hundred steps away whole", () => {
    for (const values of [
      [999, 2],
      [1, 1, 1],
      [5000, 1, 1, 1, 1, 1],
      [16, 31, 53],
      [0, 4],
    ]) {
      const steps = ringSteps(values)
      expect(steps.reduce((sum, step) => sum + step, 0)).toBe(100)
      expect(steps.every((step, at) => step > 0 === values[at]! > 0)).toBe(true)
      expect(ringSteps(steps)).toEqual(steps)
    }
  })

  it.each([
    ["items", { shape: "ring", items: named([..."ABCDEFG"]) }],
    ["items", { shape: "ring", focus: "", items: named([..."ABCDEF"]) }],
    ["items", { items: [["Loss", -2]] }],
    ["items", { items: [["Unknown", null]] }],
    ["items", { items: [["None", 0]] }],
    ["items", { items: named([..."ABCDEFGHI"]) }],
    ["total", { shape: "part", count: 1, total: 101 }],
    ["count", { shape: "part", count: 11, total: 10 }],
    ["word", { shape: "word", word: "" }],
    ["word", { shape: "word", word: "elevenchars" }],
    ["word", { shape: "word", word: "東京" }],
    ["picture", { shape: "picture", picture: ["...."] }],
    ["picture", { shape: "picture", picture: ["1z1"] }],
    ["picture", { shape: "picture", picture: ["1".repeat(25)] }],
    ["turn", { turn: 61 }],
    ["word", { word: "Launch" }],
    ["word", { word: "Launch", items: named(["North"]) }],
    ["picture", { picture: ["1"] }],
    ["count", { count: 3, total: 8 }],
    ["total", { total: 8 }],
  ])("refuses what cubes cannot draw and names %s", (field, props) => {
    expect(refusal("cubes", props)).toMatchObject({ field })
  })

  it("places a copy and takes edits after its shape changed, though it still holds the word", () => {
    const deck = { theme: styles[0]!.theme, size: formats[0]!.size, room: { w: 1200, h: 600 } }
    const word = originOf(block("cubes", { shape: "word", word: "Launch" }, deck))
    const bars = originOf(rebuildOf(word, { shape: "bars" }, deck).next)
    expect(bars.props).toMatchObject({ shape: "bars", word: "Launch" })
    expect(() => block("cubes", bars.props, deck)).not.toThrow()
    for (const sent of [{ shape: "word" }, { title: "New" }, bars.props])
      expect(() => rebuildOf(bars, sent, deck)).not.toThrow()
  })
})
