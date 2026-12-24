import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { placementRules, productFormats, startRules, style } from "../index.js"
import { startContent } from "../start-content.js"
import { productStarts, slideStarts, slideStartWrites } from "./slide-starts.js"

const { theme } = style("neutral")!
const fileIn = (size: doom.ProductSize) => doom.doomFromTree({ theme, size, slides: [{ children: [] }] })
const mint = () => {
  let count = 0
  return () => doom.nodeId(`p:${String((count += 1))}`)
}

it.each(productFormats.page)("adds a blank page in $name, whichever slide layout is asked for", ({ size }) => {
  const { doom: file, slides } = fileIn(size)
  for (const asked of [...slideStarts, "titleOnly", undefined] as const)
    expect(slideStartWrites(file, slides[0]!, mint(), asked, placementRules, startRules, startContent)).toEqual([])
})

it("keeps the four slide layouts for a deck and offers a page none", () => {
  expect(productStarts.deck.layouts).toEqual(["title", "text", "grid", "blank"])
  expect(productStarts.page.layouts).toEqual([])
})
