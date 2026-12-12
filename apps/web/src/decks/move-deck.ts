import { deckRoutes } from "@airdesign/catalog"
import { deckNotice, type NoticeDeck } from "@/decks/deck-notice"
import { answered } from "@/decks/deck-request"
import { settle, showFailed, showStatus, type ToastId } from "@/components/ui/page-notice"

export async function moveDeck(deck: NoticeDeck, onMoved: (pending: ToastId) => void | Promise<void>) {
  const key = `move-${deck.deck}`
  settle(key)
  const pending = showStatus(deckNotice(deck, "moving"))
  if (!(await answered(deckRoutes.trash.path, { deck: deck.deck }))) {
    showFailed(key, deckNotice(deck, "moveFailed"), () => void moveDeck(deck, onMoved), pending)
    return
  }
  await onMoved(pending)
}
