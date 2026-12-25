import { type Product, products } from "@airdesign/doom"

export type ListedDeck = {
  readonly deck: string
  readonly name: string
  readonly edited: string
  readonly created: string
  readonly trashed?: string
  readonly starred?: boolean
  readonly product?: Product
  readonly size?: { readonly w: number; readonly h: number }
  readonly copiedFrom?: string
  readonly doom?: { readonly rev: number }
}

export function deckPath(deck: { readonly deck: string }): string {
  return `/s/${deck.deck}`
}

export const recentCount = 6

function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
}

function newestFirst(left: ListedDeck, right: ListedDeck): number {
  const edited = Date.parse(right.edited) - Date.parse(left.edited)
  if (edited !== 0) return edited
  const created = Date.parse(right.created) - Date.parse(left.created)
  if (created !== 0) return created
  return left.deck < right.deck ? -1 : left.deck > right.deck ? 1 : 0
}

export function decksMatching<Deck extends ListedDeck>(decks: readonly Deck[], query: string): Deck[] {
  const wanted = plain(query.trim())
  return wanted === "" ? [...decks] : decks.filter((deck) => plain(deck.name).includes(wanted))
}

export function matchIn(name: string, query: string): readonly [number, number] | undefined {
  const wanted = plain(query.trim())
  const written = plain(name)
  const from = wanted === "" || written.length !== name.length ? -1 : written.indexOf(wanted)
  return from < 0 ? undefined : [from, from + wanted.length]
}

export function allDecks<Deck extends ListedDeck>(decks: readonly Deck[]): Deck[] {
  return [...decks].sort(newestFirst)
}

export function recentDecks<Deck extends ListedDeck>(decks: readonly Deck[]): Deck[] {
  return allDecks(decks).slice(0, recentCount)
}

type Made = { readonly product?: Product | undefined }

export function productOf(file: Made): Product {
  return file.product ?? "deck"
}

const startShapes = { deck: 16 / 9, page: 4 / 5, motion: 16 / 9 } satisfies Record<Product, number>

export function shapeOf(file: Pick<ListedDeck, "product" | "size">): number {
  return file.size === undefined ? startShapes[productOf(file)] : file.size.w / file.size.h
}

export function productsIn(files: readonly Made[]): Product[] {
  return products.filter((product) => files.some((file) => productOf(file) === product))
}

export function marker(files: readonly Made[]): (file: Made) => Product | undefined {
  const mixed = productsIn(files).length > 1
  return (file) => (mixed ? productOf(file) : undefined)
}

type Starrable = Made & { readonly deck: string; readonly name: string; readonly starred?: boolean }
export type StarredFile = {
  readonly deck: string
  readonly name: string
  readonly product: Product
  readonly marked: boolean
}

export function starredFiles(decks: readonly Starrable[], trash: readonly Made[]): StarredFile[] {
  const marked = productsIn([...decks, ...trash]).length > 1
  return decks
    .filter((file) => file.starred === true)
    .map((file) => ({ deck: file.deck, name: file.name, product: productOf(file), marked }))
}
