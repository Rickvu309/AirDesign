import { expect, it } from "vitest"

import { forProduct, readBy } from "./for-product.js"

const text = "Both\n{{deck}}\nA slide\n{{page}}\nA page\n{{end}}\nBoth again\n"

it("keeps what both products read and only the passage for the one asked", () => {
  expect(forProduct(text, "deck")).toBe("Both\nA slide\nBoth again\n")
  expect(forProduct(text, "page")).toBe("Both\nA page\nBoth again\n")
})

it("keeps each one-product guide to the product that names it", () => {
  expect([readBy("new-page", "page"), readBy("new-page", "deck")]).toEqual([true, false])
  expect([readBy("ad", "page"), readBy("ad", "deck")]).toEqual([true, false])
  expect([readBy("every-size", "page"), readBy("every-size", "deck")]).toEqual([true, false])
  expect([readBy("new-ad", "page"), readBy("new-ad", "deck")]).toEqual([true, false])
  expect([readBy("new-deck", "page"), readBy("new-deck", "deck")]).toEqual([false, true])
  expect([readBy("look", "page"), readBy("look", "deck")]).toEqual([true, true])
})

it("gives a film the deck's guides until it has its own", () => {
  expect(forProduct(text, "motion")).toBe(forProduct(text, "deck"))
  expect([readBy("new-deck", "motion"), readBy("new-page", "motion")]).toEqual([true, false])
})

it("takes a passage for one product alone", () => {
  expect(forProduct("A\n{{page}}\nB\n{{end}}\n", "deck")).toBe("A\n")
  expect(forProduct("A\n{{page}}\nB\n{{end}}\n", "page")).toBe("A\nB\n")
})

it("leaves a guide with no passage as it was written, other marks included", () => {
  expect(forProduct("One {{end}} two\n{{jobs}}\n", "page")).toBe("One {{end}} two\n{{jobs}}\n")
})

it("refuses a passage that is never closed or never opened", () => {
  expect(() => forProduct("{{page}}\nB\n", "deck")).toThrow("leaves its page passage open")
  expect(() => forProduct("A\n{{end}}\n", "deck")).toThrow("never opened")
})
