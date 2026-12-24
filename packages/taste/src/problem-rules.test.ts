import type { ProductSize } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { newDeckTheme, problemRules, problemRulesOf, productFormats } from "./index.js"
import { pageLook } from "./variables/index.js"

const pages = productFormats.page
const page = (w: number, h: number): ProductSize => ({ w, h, product: "page" })
const deck = (w: number, h: number): ProductSize => ({ w, h, product: "deck" })
const smallest = { a4: 16, poster: 32, square: 28, portrait: 28, story: 28 }

describe("the rules a file is judged by", () => {
  it("gives each page format its own smallest text", () => {
    expect(Object.fromEntries(pages.map(({ name, size }) => [name, problemRulesOf(size).readable]))).toEqual(smallest)
  })

  it.each(pages)("reads $name text at the page's own pixels", ({ size }) => {
    expect(problemRulesOf(size).onHeight).toBe(size.h)
  })

  it.each([
    [1920, 1080],
    [1440, 1080],
    [1234, 777],
  ])("judges a %i by %i deck by the deck rules", (w, h) => {
    expect(problemRulesOf(deck(w, h))).toBe(problemRules)
  })

  it("judges a 1920 by 1080 page apart from a deck of the same size", () => {
    const rules = problemRulesOf(page(1920, 1080))
    expect(rules).not.toEqual(problemRulesOf(deck(1920, 1080)))
    expect(rules.readable).toBe(28)
  })

  it.each(pages.filter(({ name }) => name !== "a4"))(
    "doubles every threshold in pixels on a $name page of twice the pixels",
    ({ size }) => {
      const named = problemRulesOf(size)
      const { contrast, safe } = named
      expect(problemRulesOf(page(size.w * 2, size.h * 2))).toEqual({
        ...named,
        onHeight: named.onHeight * 2,
        readable: named.readable! * 2,
        contrast: { ...contrast, large: { ...contrast!.large, size: contrast!.large.size * 2 } },
        thinRule: named.thinRule! * 2,
        loneWordScale: named.loneWordScale! * 2,
        crossingScale: named.crossingScale! * 2,
        ...(safe === undefined ? {} : { safe: { top: safe.top * 2, bottom: safe.bottom * 2 } }),
      })
    },
  )

  it.each([
    ["an A4 page on its side", page(2000, 1414), smallest.a4],
    ["a poster on its side", page(2828, 2000), smallest.poster],
    ["a phone page taller than a story", page(1080, 2340), smallest.story],
  ])("reads %s by the format it is held as", (_, size, least) => {
    expect(problemRulesOf(size).readable).toBe(least)
  })

  it.each([
    [300, 250],
    [320, 50],
    [728, 90],
    [160, 600],
    [300, 600],
    [320, 480],
    [970, 250],
  ])("holds words on a %i by %i banner to 10 px, in the check and in what a block draws", (w, h) => {
    const size = page(w, h)
    expect(problemRulesOf(size).readable).toBe(10)
    const scale = 0.25
    const drawn = Object.entries(pageLook(newDeckTheme, size, undefined, scale).variables)
    const sizes = drawn.flatMap(([name, value]) => (name.startsWith("size.") ? [Number(value) * scale] : []))
    expect(Math.min(...sizes)).toBe(10)
  })

  it.each([
    ["a square of 640", page(640, 640), (28 * 640) / 1080],
    ["1200 by 628", page(1200, 628), (28 * 628) / 1080],
    ["A4 in points", page(595, 842), (16 * 595) / 1414],
  ])("leaves the smallest words on %s as they were", (_, size, least) => {
    expect(problemRulesOf(size).readable).toBeCloseTo(least, 10)
  })

  it.each([
    ["story", page(1080, 1920), { top: 270, bottom: 380 }],
    ["half size story", page(540, 960), { top: 135, bottom: 190 }],
    ["a4", page(1414, 2000), undefined],
    ["poster", page(2000, 2828), undefined],
    ["square", page(1080, 1080), undefined],
    ["portrait", page(1080, 1350), undefined],
    ["taller than a story", page(1080, 2400), undefined],
    ["wider than a story", page(1200, 1920), undefined],
    ["wide", page(1920, 1080), undefined],
  ])("keeps safe room only on a story shape: %s", (_, size, safe) => {
    expect(problemRulesOf(size).safe).toEqual(safe)
  })

  it.each([...pages.map(({ size }) => size), page(1920, 1080), page(1234, 777)])(
    "asks no slide layout of a $w by $h page",
    (size) => {
      expect(problemRulesOf(size)).not.toHaveProperty("shape")
    },
  )
})
