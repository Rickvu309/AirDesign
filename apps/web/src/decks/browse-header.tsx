import type { ReactNode } from "react"
import { NewFileButton, type NewFileActions } from "@/decks/new-file-button"
import { ViewSwitch } from "@/decks/view-switch"

export function BrowseHeader({
  title,
  filter,
  view,
  scope,
  newFile,
  trailing,
  links,
}: {
  title: string
  filter?: ReactNode
  view?: "grid" | "list" | undefined
  scope?: "recents" | "all" | undefined
  newFile?: NewFileActions | undefined
  trailing?: ReactNode
  links?: { grid: string; list: string } | undefined
}) {
  return (
    <header
      data-decks-header
      className="flex h-8 items-center justify-between max-md:h-auto max-md:flex-wrap max-md:gap-2"
    >
      <div className="flex items-center gap-4 whitespace-nowrap max-lg:gap-2">
        <h1 className="h-8 text-[length:var(--type-title)] leading-8 font-medium tracking-page-title text-foreground">
          {title}
        </h1>
        {filter}
      </div>
      {trailing ?? (
        <div className="flex items-center gap-2">
          <NewFileButton {...newFile} />
          {view && (scope || links) ? <ViewSwitch active={view} scope={scope} links={links} /> : null}
        </div>
      )}
    </header>
  )
}
