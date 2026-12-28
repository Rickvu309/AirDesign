import type { ReactNode } from "react"
import { useAccountProfile } from "@/account/account-profile"
import { ChristmasTurn } from "@/christmas/christmas"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { Input } from "@/components/ui/input"
import { homeCopy } from "@/copy/home-copy"
import { settingsCopy } from "@/copy/settings-copy"
import { accountName } from "@/decks/account-name"
import { DeckGlyph } from "@/decks/deck-glyph"
import { cn } from "@/lib/class-names"
import { composing } from "@/lib/composing"
import { usePageMark } from "@/lib/page-mark"

export function MobileHome({
  section,
  filter,
  email,
  query,
  onSearch,
  onSignOut,
  onNew,
  children,
}: {
  section: "recents" | "all-decks" | "trash"
  filter?: ReactNode
  email: string
  query: string
  onSearch: (query: string) => void
  onSignOut: () => void
  onNew?: (() => void) | undefined
  children: ReactNode
}) {
  usePageMark("own-insets")
  const profile = useAccountProfile()
  const name = profile?.name || accountName(email)
  return (
    <main
      data-mobile-home
      data-decks-main
      className="mx-auto min-h-dvh max-w-150 pb-[max(1.5rem,env(safe-area-inset-bottom))] [padding-inline-start:max(1rem,env(safe-area-inset-left))] [padding-inline-end:max(1rem,env(safe-area-inset-right))]"
    >
      <header className="pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex min-h-12 items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-[length:var(--type-title)] font-semibold tracking-page-title text-foreground">
              {homeCopy.files}
            </h1>
            {filter}
          </div>
          {email !== "" && (
            <DropdownMenu>
              <DropdownMenuTrigger
                type="button"
                aria-label={settingsCopy.account}
                variant="account-avatar"
                className="shrink-0"
              >
                <span
                  aria-hidden="true"
                  data-hat="person"
                  className="relative flex size-8 items-center justify-center rounded-full bg-navy text-sm font-semibold text-white"
                >
                  {[...name][0]?.toUpperCase()}
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto max-w-60 min-w-40">
                <p className="truncate px-2 py-2 text-[length:var(--type-caption)] text-muted-foreground">{email}</p>
                <ChristmasTurn item={(props) => <DropdownMenuItem className="min-h-11" {...props} />} />
                <DropdownMenuItem className="min-h-11" onClick={onSignOut}>
                  {settingsCopy.signOut}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        <form role="search" className="relative mt-3" onSubmit={(event) => event.preventDefault()}>
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">
            <DeckGlyph name="search" size={18} />
          </span>
          <Input
            type="search"
            name="q"
            aria-label="Search"
            placeholder="Search"
            value={query}
            enterKeyHint="search"
            onChange={(event) => onSearch(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (composing(event) || event.key !== "Escape" || query === "") return
              event.preventDefault()
              onSearch("")
            }}
            variant="deck-search"
          />
        </form>
        <nav aria-label={homeCopy.files} className="mt-3 flex items-center gap-1">
          {[
            { id: "recents", label: "Recents", href: "/recents" },
            { id: "all-decks", label: homeCopy.allFiles, href: "/all" },
          ].map(({ id, label, href }) => (
            <a
              key={id}
              href={href}
              aria-current={section === id ? "page" : undefined}
              className={cn(
                "flex min-h-11 touch-manipulation items-center rounded-[var(--shape-card)] px-3 text-sm select-none [-webkit-tap-highlight-color:transparent] active:bg-line",
                section === id ? "bg-line font-semibold text-foreground" : "font-medium text-muted-foreground",
              )}
            >
              {label}
            </a>
          ))}
        </nav>
      </header>
      {children}
      {onNew === undefined ? null : (
        <>
          <div aria-hidden="true" className="h-20" />
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <span className="pointer-events-auto">
              <Button type="button" variant="signature" size="pill" data-new-video onClick={onNew}>
                <span className="flex items-center gap-2">
                  <EditorIcon name="plus" size={16} />
                  {homeCopy.newVideo}
                </span>
              </Button>
            </span>
          </div>
        </>
      )}
    </main>
  )
}
