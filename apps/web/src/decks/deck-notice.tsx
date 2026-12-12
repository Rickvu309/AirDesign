import { productCopy } from "@/copy/product-copy"
import type { ListedDeck } from "@/decks/deck-listing"
import { DeckThumbnail } from "@/decks/deck-thumbnail"
import "./deck-notice.css"

export type NoticeDeck = Pick<ListedDeck, "deck" | "name" | "doom">

type State = "moving" | "moved" | "moveFailed" | "restoring" | "restored" | "restoreFailed"

export function deckNotice(deck: NoticeDeck, state: State) {
  return {
    title: productCopy[state],
    detail: deck.name,
    preview: (
      <div aria-hidden="true" inert className="deck-reader" data-state={state}>
        <div className="deck-reader-slide">
          {deck.doom && <DeckThumbnail deck={deck.deck} rev={deck.doom.rev} name={deck.name} inset={0} />}
        </div>
      </div>
    ),
  }
}
