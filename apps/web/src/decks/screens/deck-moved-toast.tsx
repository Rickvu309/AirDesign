import { useEffect } from "react"
import { toast } from "@/components/ui/toast"
import { PageToaster } from "@/components/ui/page-notice"
import { ActionPill } from "@/components/ui/action-pill"
import { productCopy } from "@/copy/product-copy"
import { deckNotice, type NoticeDeck } from "@/decks/deck-notice"
import { DeckBrowser } from "@/decks/deck-browser"
import { DeckCard, DeckGrid } from "@/decks/deck-card"
import { movedDeckCards } from "@/decks/sample-decks"

export function MovedToast({
  deck = { deck: "sample", name: "Pricing Strategy Review" },
  onUndo,
  onClose,
}: {
  onClose?: () => void
  deck?: NoticeDeck
  onUndo?: (pointer: boolean) => void
}) {
  return (
    <ActionPill
      text={deckNotice(deck, "moved")}
      action={productCopy.undo}
      onAct={(pointer) => onUndo?.(pointer)}
      onClose={onClose}
    />
  )
}

const stillMovedToastOptions = {
  className: "!animate-none",
  style: { opacity: 1, transform: "translateY(0)", transition: "none" },
}

export function DeckMovedToast() {
  useEffect(() => {
    toast.notice((_, close) => <MovedToast onClose={close} />, { id: "deck-moved", ...stillMovedToastOptions })
  }, [])
  return (
    <DeckBrowser title="Recents" active="recents" view="grid" scope="recents">
      <DeckGrid>
        {movedDeckCards.map((deck) => (
          <DeckCard key={deck.name} name={deck.name} edited={deck.edited} />
        ))}
      </DeckGrid>
      <PageToaster />
    </DeckBrowser>
  )
}
