import { fileWords, spokenNouns, wordsInside } from "@airdesign/catalog/product-nouns"
import type { Product } from "@airdesign/doom"

export const forEachProduct = <Copy>(
  say: (words: (typeof fileWords)[Product]) => Copy,
): Readonly<Record<Product, Copy>> => ({
  deck: say(fileWords.deck),
  page: say(fileWords.page),
  motion: say(wordsInside(spokenNouns.motion)),
})
