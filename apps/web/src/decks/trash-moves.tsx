import { deckRoutes } from "@airdesign/catalog"
import { settle, showFailed, showStatus, type ToastId } from "@/components/ui/page-notice"
import { toast } from "@/components/ui/toast"
import { deckNotice, type NoticeDeck } from "@/decks/deck-notice"
import { leftBy, moveDeck } from "@/decks/move-deck"
import { MovedToast } from "@/decks/screens/deck-moved-toast"

type File = { readonly deck: string }

function onDeck(): boolean {
  return document.activeElement?.closest("[data-decks-main] article") != null
}

function keepFocus() {
  const heading = document.querySelector("h1")
  if (!(heading instanceof HTMLElement)) return
  heading.tabIndex = -1
  heading.focus()
}

export function trashMoves(refresh: (shiftAt?: string) => Promise<void>) {
  async function restore(decks: readonly File[], shown: NoticeDeck, pointer = false, moved?: ToastId) {
    const shiftAt = pointer ? window.location.href : undefined
    const held = onDeck() || document.activeElement?.closest("[data-sonner-toast]") != null
    const key = `restore-${shown.deck}`
    if (moved === undefined) settle(key)
    const pending = showStatus(deckNotice(shown, "restoring"), moved)
    const left = await leftBy(deckRoutes.restore.path, decks)
    if (left.length > 0) {
      showFailed(key, deckNotice(shown, "restoreFailed"), () => void restore(left, shown), pending)
      if (left.length < decks.length) await refresh()
      return
    }
    showStatus(deckNotice(shown, "restored"), pending, 4000)
    await refresh(shiftAt)
    if (held) keepFocus()
  }

  async function move(decks: readonly File[], shown: NoticeDeck, held = onDeck(), pointer = false) {
    const shiftAt = pointer ? window.location.href : undefined
    const listAgain = async () => {
      await refresh(shiftAt)
      if (held) keepFocus()
    }
    const onMoved = async (pending: ToastId) => {
      await listAgain()
      toast.notice(
        (id, close) => (
          <MovedToast deck={shown} onClose={close} onUndo={(pointer) => void restore(decks, shown, pointer, id)} />
        ),
        {
          id: pending,
        },
      )
    }
    await moveDeck(decks, shown, onMoved, listAgain)
  }

  return { move, restore }
}
