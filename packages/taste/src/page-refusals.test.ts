import type { ProductSize } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { pageWords, wordsFor } from "./catalog/page-refusal.js"
import { block, BlockPropertyError, blocks, formats, productFormats, style } from "./index.js"

const { theme } = style("house")!
const portrait = productFormats.page.find(({ name }) => name === "portrait")!.size
const doubled: ProductSize = { ...portrait, w: portrait.w * 2, h: portrait.h * 2 }

function refusal(name: string, props: object, size: ProductSize, room: { readonly w?: number; readonly h?: number }) {
  try {
    block(name, props, { theme, size, room })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  return undefined
}

const numbers = (words: string) => [...words.matchAll(/(\d+) px/gu)].map(([, value]) => Number(value))
const cases = [
  ["multi-region-failover", { w: 200, h: 100 }],
  ["data-partitioning", { w: 200, h: 100 }],
  ["data-pipeline", { w: 500, h: 200 }],
] as const

describe("a block's refusal on a page", () => {
  it.each(cases)("gives %s's sizes in the page's own pixels on a custom size", (name, { w, h }) => {
    const said = numbers(refusal(name, {}, portrait, { w, h })!.message)
    const twice = numbers(refusal(name, {}, doubled, { w: w * 2, h: h * 2 })!.message)
    expect(said.length).toBeGreaterThan(0)
    expect(twice).toHaveLength(said.length)
    twice.forEach((value, at) => expect(Math.abs(value - said[at]! * 2)).toBeLessThanOrEqual(2))
  })

  it("names a width that draws the block when it is followed", () => {
    const { wider, message } = refusal("gauge", {}, doubled, { w: 800, h: 800 })!
    expect(message).toContain(`a box at least ${String(wider)} px wide`)
    expect(refusal("gauge", {}, doubled, { w: wider!, h: 800 })).toBeUndefined()
  })

  it.each(blocks().map(({ name }) => name))("says page, never slide, for %s", { timeout: 60_000 }, (name) => {
    for (const room of [
      { w: 200, h: 100 },
      { w: 500, h: 200 },
    ])
      expect((refusal(name, {}, portrait, room)?.message ?? "").replaceAll("size slide", "")).not.toMatch(/slide/u)
  })

  it("keeps the person's own words", () => {
    const words = "Pool slide 20 px"
    const note = `${words} to CDN has a 10 px lane on one slide, for "the slide", or use size slide`
    expect(pageWords(note, { links: [{ from: words }] }, 2)).toBe(
      `${words} to CDN has a 20 px lane on one page, for "the slide", or use size slide`,
    )
  })

  it.each([
    ["shortened with an ellipsis", "Support chat on every slide 20 px w…"],
    ["cut with no mark", "Support chat on every slide 20 px wide for the supp"],
  ])("keeps a long name that the block %s", (_, shown) => {
    const name = "Support chat on every slide 20 px wide for the support people of the north region"
    expect(pageWords(`${shown} to CDN has a 10 px lane on one slide`, { elements: [{ name }] }, 2)).toBe(
      `${shown} to CDN has a 20 px lane on one page`,
    )
  })

  it("keeps a name whose odd spaces and emoji the refusal tidied", () => {
    const name = "Support \u2764\ufe0f  chat\u00a0slide board"
    expect(pageWords("Support \u2764 chat slide board needs one slide", { name }, 1)).toBe(
      "Support \u2764 chat slide board needs one page",
    )
  })

  it.each(["dynamic-view", "data-mesh", "high-availability"])("says page when %s is set to size slide", (name) => {
    const said = refusal(name, { size: "slide" }, portrait, {})!.message
    expect(said).toMatch(/a page's body/u)
    expect(said.replaceAll("size slide", "")).not.toMatch(/slide/u)
  })

  it("names an unknown field as it was sent", () => {
    expect(refusal("gauge", { slide: 1 }, portrait, {})!.message).toContain("unknown property slide")
  })

  it("answers a list of thousands of words", () => {
    const items = Array.from({ length: 6000 }, () => "slide")
    expect(refusal("checklist", { items }, portrait, {})).toBeInstanceOf(BlockPropertyError)
  })

  it("leaves a number alone where the block is drawn at its own size", () => {
    expect(pageWords("it is 3.4 px across on the slide", {}, 1)).toBe("it is 3.4 px across on the page")
  })

  it("still says slide in a deck", () => {
    const note = "it is 3.4 px across on the slide"
    expect(wordsFor(formats[0]!.size, note)).toBe(note)
    const steps = Array.from({ length: 40 }, (_, at) => `Step ${String(at)}`)
    const said = refusal(
      "before-and-after",
      { aspects: steps.map((name) => ({ name, before: "1", after: "2", change: "" })) },
      formats[0]!.size,
      {},
    )
    expect(said!.message).toContain("across slides")
  })
})
