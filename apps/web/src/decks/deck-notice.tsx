import type { Product } from "@airdesign/doom"
import { homeCopy } from "@/copy/home-copy"
import { productCopy } from "@/copy/product-copy"
import { type ListedDeck, productOf } from "@/decks/deck-listing"
import { DeckThumbnail } from "@/decks/deck-thumbnail"
import "./deck-notice.css"

export type NoticeDeck = Pick<ListedDeck, "deck" | "name" | "doom" | "product">

const slideInsets = { deck: 0, page: 3, motion: 0 } satisfies Record<Product, number>

type State = "moving" | "moved" | "moveFailed" | "restoring" | "restored" | "restoreFailed" | "renameFailed"

export function deckNotice(deck: NoticeDeck, state: State) {
  return {
    title: state === "renameFailed" ? homeCopy.renameFailed : productCopy[state],
    detail: deck.name,
    preview: (
      <div aria-hidden="true" inert className="deck-reader" data-state={state}>
        <div className="deck-reader-slide" data-product={productOf(deck)}>
          {deck.doom && (
            <DeckThumbnail deck={deck.deck} rev={deck.doom.rev} name={deck.name} inset={slideInsets[productOf(deck)]} />
          )}
        </div>
      </div>
    ),
  }
}
