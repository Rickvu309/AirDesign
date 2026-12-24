import { readDeckName } from "@airdesign/catalog"
import { limits, type Doom, type Product } from "@airdesign/doom"
import { nameTooLongOf } from "@/copy/product-copy"
import { intentWrites } from "./editor-intents"
import type { EditorClient } from "./use-deck"
import { editorFileCopy } from "@/copy/editor-copy"

export type NameReading = { readonly ok: true; readonly name: string } | { readonly ok: false; readonly words: string }

export function nameReading(product: Product, text: string): NameReading {
  const name = readDeckName(text)
  if (name !== undefined) return { ok: true, name }
  const size = [...text.trim()].length
  return { ok: false, words: size > limits.name ? nameTooLongOf(limits.name) : editorFileCopy[product].nameEmpty }
}

export function deckName(view: Doom): string {
  const deck = [...view.nodes.values()].find((node) => node.type === "deck")
  return deck?.type === "deck" ? (deck.name ?? "") : ""
}

export function renameDeck(client: Pick<EditorClient, "view" | "push">, name: string): void {
  const made = intentWrites(client.view(), [{ op: "variables", name }])
  if (made !== null) client.push(made.writes)
}
