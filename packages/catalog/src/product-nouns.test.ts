import { products } from "@airdesign/doom"
import { expect, it } from "vitest"

import { fileWords, productNouns, spokenNouns } from "./product-nouns.js"

it("names a file and its units for every product, with a plural for each", () => {
  expect(Object.keys(productNouns)).toEqual([...products])
  expect(products.map((product) => Object.values(productNouns[product].file))).toEqual([
    ["deck", "decks"],
    ["page", "pages"],
    ["film", "films"],
  ])
  expect(products.map((product) => [0, 1, 2].map((count) => fileWords[product].unitsOf(count)))).toEqual([
    ["0 slides", "1 slide", "2 slides"],
    ["0 pages", "1 page", "2 pages"],
    ["0 shots", "1 shot", "2 shots"],
  ])
})

it("says video to a person, where an agent and the code say film", () => {
  expect(spokenNouns).toEqual({
    ...productNouns,
    motion: { ...productNouns.motion, file: { one: "video", other: "videos" } },
  })
})

it("says file inside a page file, where page already means one of its pages", () => {
  expect(fileWords.deck).toMatchObject({ file: "deck", unit: "slide", Units: "Slides" })
  expect(fileWords.page).toMatchObject({ file: "file", unit: "page", Units: "Pages" })
})
