import { childrenOf, deckNode } from "./doom-walk.js"
import type { NodeId } from "./ids.js"
import type { Doom } from "./doom.js"
import type { DeckValues } from "./deck-values.js"
import type { Product } from "./limits.js"
import type { Theme } from "./theme.js"

export type DeckLook = {
  readonly theme: Theme
  readonly language?: string
  readonly size: { readonly w: number; readonly h: number }
  readonly values?: DeckValues
}

export function deckOf(doom: Doom): DeckLook {
  const deck = deckNode(doom)
  if (deck?.theme === undefined || deck.size === undefined) throw new Error("no deck with a theme and a size")
  return {
    theme: deck.theme,
    size: deck.size,
    ...(deck.language === undefined ? {} : { language: deck.language }),
    ...(deck.values === undefined ? {} : { values: deck.values }),
  }
}

export const deckProduct = (doom: Doom): Product => deckNode(doom)?.product ?? "deck"

export const deckName = (doom: Doom): string => deckNode(doom)?.name ?? ""

export function* deckTexts(value: Doom): Iterable<string> {
  function* walk(id: NodeId): Iterable<string> {
    for (const node of childrenOf(value, id)) {
      if (node.type === "shape" && node.text !== undefined) yield node.text.chars
      yield* walk(node.id)
    }
  }
  const deck = deckNode(value)
  if (deck !== undefined) yield* walk(deck.id)
}
