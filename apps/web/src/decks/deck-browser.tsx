import type { ReactNode } from "react"
import { BrowseHeader } from "@/decks/browse-header"
import type { NewDeckActions } from "@/decks/new-deck-button"
import type { StarredFile } from "@/decks/deck-listing"
import { DecksShell } from "@/decks/decks-shell"
import type { DeckSection } from "@/decks/deck-routes"

export function DeckBrowser({
  title,
  filter,
  active,
  view,
  scope,
  firstVisit = false,
  newDeck,
  trailing,
  children,
  account,
  links,
  onSignOut,
  onNavigate,
  search,
  starred,
}: {
  title: string
  filter?: ReactNode
  active: DeckSection
  view?: "grid" | "list" | undefined
  scope?: "recents" | "all" | undefined
  firstVisit?: boolean
  newDeck?: NewDeckActions | undefined
  trailing?: ReactNode
  children: ReactNode
  account?: { email: string } | undefined
  links?: { grid: string; list: string } | undefined
  onSignOut?: (() => void) | undefined
  onNavigate?: ((path: string) => void) | undefined
  search?: { value: string; onChange: (value: string) => void; onOpen?: (() => void) | undefined } | undefined
  starred?: readonly StarredFile[] | undefined
}) {
  return (
    <div className="screen-frame reflow-frame">
      <DecksShell
        active={active}
        firstVisit={firstVisit}
        account={account}
        onSignOut={onSignOut}
        onNavigate={onNavigate}
        search={search}
        starred={starred}
      >
        <BrowseHeader
          title={title}
          filter={filter}
          view={view}
          scope={scope}
          newDeck={newDeck}
          trailing={trailing}
          links={links}
        />
        {children}
      </DecksShell>
    </div>
  )
}
