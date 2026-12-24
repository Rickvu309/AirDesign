import { homeCopy } from "@/copy/home-copy"
import { DeckBrowser } from "@/decks/deck-browser"
import { DeckTable } from "@/decks/deck-row"
import { recentDeckRows } from "@/decks/sample-decks"

export function AllDecksList() {
  return (
    <DeckBrowser title={homeCopy.allFiles} active="all-decks" view="list" scope="all">
      <DeckTable rows={recentDeckRows} />
    </DeckBrowser>
  )
}
