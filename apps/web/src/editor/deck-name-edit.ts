import { readDeckName } from "@airdesign/catalog"
import { limits, type Doom } from "@airdesign/doom"
import { productCopy, nameTooLongOf } from "@/copy/product-copy"

export type NameReading = { readonly ok: true; readonly name: string } | { readonly ok: false; readonly words: string }

export function nameReading(text: string): NameReading {
  const name = readDeckName(text)
  if (name !== undefined) return { ok: true, name }
  const size = [...text.trim()].length
  return { ok: false, words: size > limits.name ? nameTooLongOf(limits.name) : productCopy.nameEmpty }
}

export function deckName(view: Doom): string {
  const deck = [...view.nodes.values()].find((node) => node.type === "deck")
  return deck?.type === "deck" ? (deck.name ?? "") : ""
}
