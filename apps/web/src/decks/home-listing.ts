import { sendQueued } from "@airdesign/live"
import type { ListedDeck } from "@/decks/deck-listing"

export type Deck = ListedDeck & { readonly doom: { readonly rev: number } }
export type Listing = { ok: true; account: { email: string; videos?: boolean }; decks: Deck[]; trash: Deck[] }

export async function withDevice(listing: Listing): Promise<Listing> {
  const listed = [...listing.decks, ...listing.trash].map((deck) => deck.deck)
  const stars = await sendQueued(listed).catch(() => new Map<string, boolean>())
  const shown = (decks: Deck[]) =>
    decks.map((deck) => ({ ...deck, starred: stars.get(deck.deck) ?? deck.starred === true }))
  return { ...listing, decks: shown(listing.decks), trash: shown(listing.trash) }
}

export function namedIn(listing: Listing, deck: string, name: string, from?: string): Listing {
  const named = (each: Deck) => each.deck === deck && (from === undefined || each.name === from)
  return { ...listing, decks: listing.decks.map((each) => (named(each) ? { ...each, name } : each)) }
}

export function starredIn(listing: Listing, deck: string, starred: boolean): Listing {
  const shown = (decks: Deck[]) => decks.map((each) => (each.deck === deck ? { ...each, starred } : each))
  return { ...listing, decks: shown(listing.decks), trash: shown(listing.trash) }
}
