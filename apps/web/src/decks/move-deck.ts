import { deckRoutes } from "@airdesign/catalog"
import { deckNotice, type NoticeDeck } from "@/decks/deck-notice"
import { answered } from "@/decks/deck-request"
import { settle, showFailed, showStatus, type ToastId } from "@/components/ui/page-notice"

export async function moveDeck(
  decks: readonly { readonly deck: string }[],
  shown: NoticeDeck,
  onMoved: (pending: ToastId) => void | Promise<void>,
  onSome?: () => void | Promise<void>,
): Promise<void> {
  const key = `move-${shown.deck}`
  settle(key)
  const pending = showStatus(deckNotice(shown, "moving"))
  const left = await leftBy(deckRoutes.trash.path, decks)
  if (left.length > 0) {
    showFailed(key, deckNotice(shown, "moveFailed"), () => void moveDeck(left, shown, onMoved, onSome), pending)
    if (left.length < decks.length) await onSome?.()
    return
  }
  await onMoved(pending)
}

export async function leftBy<Deck extends { readonly deck: string }>(
  path: string,
  decks: readonly Deck[],
): Promise<readonly Deck[]> {
  const done = await Promise.all(decks.map(({ deck }) => answered(path, { deck })))
  return decks.filter((_, at) => done[at] !== true)
}
