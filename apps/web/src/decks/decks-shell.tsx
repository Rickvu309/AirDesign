import { productVersion } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { useAccountProfile } from "@/account/account-profile"
import { ChristmasSledge, ChristmasTurn } from "@/christmas/christmas"
import { FeedbackDialog } from "@/account/feedback-dialog"
import { showMessenger } from "@/account/messenger"
import { useMessengerState } from "@/account/use-messenger"
import { useId, useRef, useState, type ReactNode } from "react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { AiraIcon } from "@/aira-body/aira-icon"
import { Input } from "@/components/ui/input"
import { DeckGlyph } from "@/decks/deck-glyph"
import { accountName } from "@/decks/account-name"
import { AgentButton, AgentPromo } from "@/decks/agent-promo"
import { ConnectAgent } from "@/decks/connect-agent"
import { deckPath, type StarredFile } from "@/decks/deck-listing"
import { ProductGlyph, ProductMark } from "@/decks/product-mark"
import { account, starredFolders } from "@/decks/sample-decks"
import { deckRoutes, type DeckSection } from "@/decks/deck-routes"
import { settingsPaths, type SettingsPath } from "@/account/settings-paths"
import { feedbackCopy } from "@/copy/feedback-copy"
import { messengerCopy } from "@/copy/messenger-copy"
import { settingsCopy } from "@/copy/settings-copy"
import { homeCopy } from "@/copy/home-copy"
import { productCopy } from "@/copy/product-copy"
import { templateCopy } from "@/copy/template-copy"
import { cn } from "@/lib/class-names"
import { composing } from "@/lib/composing"

const sections: {
  id: DeckSection
  label: string
  href: string
  page: string
  glyph: "clock" | "globe" | "decks" | "trash" | "gear" | "spark"
  size: number
}[] = [
  { id: "recents", label: "Recents", href: deckRoutes.recentsGrid, page: "/recents", glyph: "clock", size: 15 },
  {
    id: "community",
    label: templateCopy.community,
    href: deckRoutes.community,
    page: "/community",
    glyph: "globe",
    size: 15,
  },
  { id: "aira", label: productCopy.agentName, href: deckRoutes.aira, page: "/aira", glyph: "spark", size: 15 },
  { id: "all-decks", label: homeCopy.allFiles, href: deckRoutes.allDecksGrid, page: "/all", glyph: "decks", size: 15 },
  { id: "trash", label: "Trash", href: deckRoutes.trash, page: "/trash", glyph: "trash", size: 14 },
  { id: "settings", label: "Settings", href: deckRoutes.settings, page: settingsPaths.usage, glyph: "gear", size: 15 },
]

type SectionGlyph = (typeof sections)[number]["glyph"]

function SectionIcon({ glyph, size }: { glyph: SectionGlyph; size: number }) {
  return glyph === "spark" ? <AiraIcon size={size} /> : <DeckGlyph name={glyph} size={size} />
}

const settingsMenu = [
  { path: settingsPaths.usage, label: settingsCopy.usage },
  { path: settingsPaths.agents, label: settingsCopy.agents },
  { path: settingsPaths.account, label: settingsCopy.account },
]

const iconColumn = "flex size-5 shrink-0 items-center justify-center"

const starredRow =
  "flex h-7 items-center gap-2 rounded-md px-2 text-left text-[length:var(--type-dense)] leading-[var(--leading-body)] text-quiet hover:bg-black/4"

function StarredRow({ name, product, marked }: { name: string; product: Product; marked: boolean }) {
  return (
    <>
      <span data-sidebar-icon className={cn(iconColumn, "text-muted-foreground")}>
        {marked ? <ProductMark product={product} /> : <ProductGlyph product={product} size={14} />}
      </span>
      <span data-sidebar-label className="truncate">
        {name}
      </span>
    </>
  )
}

const accountButton = "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-black/4"

const unreadDot = "size-1.5 shrink-0 rounded-full bg-primary"

function AccountFace({
  account: realAccount,
  unread = false,
}: {
  account?: { email: string } | undefined
  unread?: boolean
}) {
  const profile = useAccountProfile()
  const name =
    realAccount === undefined
      ? account.name
      : profile?.name || (realAccount.email === "" ? settingsCopy.account : accountName(realAccount.email))
  return (
    <>
      <span
        data-sidebar-icon
        data-hat="person"
        className="relative flex size-5 shrink-0 items-center justify-center rounded-full bg-navy text-[length:var(--type-caption)] leading-none font-semibold text-white"
      >
        {realAccount === undefined ? account.initials : [...name][0]?.toUpperCase()}
        {unread && (
          <span data-messenger-unread className={cn(unreadDot, "absolute -top-0.5 -right-0.5 ring-2 ring-canvas")} />
        )}
      </span>
      <span
        data-account-name
        data-sidebar-label
        title={realAccount?.email || name}
        className="min-w-0 flex-1 truncate text-[length:var(--type-dense)] leading-[var(--leading-body)] font-medium text-foreground"
      >
        {name}
      </span>
      <span className="shrink-0 text-faint">
        <DeckGlyph name="chevron" size={12} />
      </span>
    </>
  )
}

export function DecksShell({
  active,
  children,
  firstVisit = false,
  account: realAccount,
  onSignOut,
  onNavigate,
  search,
  starred,
  settingsTab,
}: {
  settingsTab?: SettingsPath
  active?: DeckSection
  children: ReactNode
  firstVisit?: boolean
  account?: { email: string } | undefined
  onSignOut?: (() => void) | undefined
  onNavigate?: ((path: string) => void) | undefined
  search?: { value: string; onChange: (value: string) => void; onOpen?: (() => void) | undefined } | undefined
  starred?: readonly StarredFile[] | undefined
}) {
  const profile = useAccountProfile()
  const messenger = useMessengerState()
  const unread = messenger.ready && messenger.unread > 0
  const accountTrigger = useRef<HTMLButtonElement>(null)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const onConnect = () => setConnecting(true)
  const starredLabel = useId()
  const empty = realAccount ? starred?.length === 0 : firstVisit
  const mapped = sections.map((section) => (realAccount ? { ...section, href: section.page } : section))
  const primary = mapped.slice(0, 2)
  const rest = mapped.slice(2)
  return (
    <div className="flex size-full max-md:flex-col">
      <aside
        data-decks-sidebar
        className="flex h-full w-[var(--decks-sidebar-width)] shrink-0 flex-col bg-canvas px-3 pt-2.5 pb-3 max-md:h-auto max-md:w-full"
      >
        {realAccount && onSignOut ? (
          <>
            {feedbackOpen && (
              <FeedbackDialog
                source={{ page: "home" }}
                onClose={() => setFeedbackOpen(false)}
                returnFocus={accountTrigger}
              />
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                ref={accountTrigger}
                type="button"
                className={accountButton}
                aria-label={
                  realAccount.email === ""
                    ? undefined
                    : [profile?.name || accountName(realAccount.email), realAccount.email]
                        .concat(unread ? [messengerCopy.unread] : [])
                        .join(", ")
                }
              >
                <AccountFace account={realAccount} unread={unread} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" finalFocus={() => !feedbackOpen}>
                {realAccount.email !== "" && (
                  <p
                    data-account-email
                    className="truncate px-2 py-1.5 text-[length:var(--type-caption)] leading-[var(--leading-body)] text-muted-foreground"
                  >
                    {realAccount.email}
                  </p>
                )}
                {settingsMenu.map((item) => (
                  <DropdownMenuItem
                    key={item.path}
                    onClick={() => {
                      if (onNavigate) onNavigate(item.path)
                      else window.location.assign(item.path)
                    }}
                  >
                    {item.label}
                  </DropdownMenuItem>
                ))}
                {messenger.ready && (
                  <DropdownMenuItem
                    data-messenger-action
                    aria-label={unread ? `${messengerCopy.open}, ${messengerCopy.unread}` : undefined}
                    onClick={showMessenger}
                  >
                    {messengerCopy.open}
                    {unread && <span data-messenger-unread className={cn(unreadDot, "ml-auto")} />}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem data-feedback-action onClick={() => setFeedbackOpen(true)}>
                  {feedbackCopy.title}
                </DropdownMenuItem>
                <ChristmasTurn item={(props) => <DropdownMenuItem {...props} />} />
                <DropdownMenuItem onClick={onSignOut}>{settingsCopy.signOut}</DropdownMenuItem>
                <p
                  data-product-version
                  className="px-2 pt-1.5 pb-1 text-[length:var(--type-caption)] leading-[var(--leading-body)] text-muted-foreground"
                >
                  {settingsCopy.version(productVersion)}
                </p>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : (
          <button type="button" className={accountButton}>
            <AccountFace account={realAccount} />
          </button>
        )}
        <form
          role="search"
          action="/"
          method="get"
          className="relative mt-2 block"
          onSubmit={(event) => {
            if (search || !realAccount) event.preventDefault()
            search?.onOpen?.()
          }}
        >
          <span
            data-sidebar-icon
            className={cn(iconColumn, "pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-faint")}
          >
            <DeckGlyph name="search" size={14} />
          </span>
          <Input
            type="search"
            name="q"
            placeholder="Search"
            aria-label="Search"
            {...(search
              ? {
                  value: search.value,
                  onChange: (event) => search.onChange(event.currentTarget.value),
                  onKeyDown: (event) => {
                    if (composing(event) || event.key !== "Escape" || search.value === "") return
                    event.preventDefault()
                    search.onChange("")
                  },
                }
              : {})}
            className="h-7 rounded-md bg-background pl-9 text-[length:var(--type-dense)] placeholder:text-quiet md:text-[length:var(--type-dense)]"
          />
        </form>
        <nav className="mt-3" aria-label={homeCopy.files}>
          <div className="flex flex-col gap-0.5">
            {primary.map((section) => (
              <a
                key={section.id}
                href={section.href}
                className={cn(
                  "flex h-7 items-center gap-2 rounded-md px-2 text-[length:var(--type-dense)] leading-[var(--leading-body)]",
                  active === section.id ? "bg-line font-medium text-foreground" : "text-quiet hover:bg-black/4",
                )}
                aria-current={active === section.id ? "page" : undefined}
              >
                <span data-sidebar-icon className={iconColumn}>
                  <SectionIcon glyph={section.glyph} size={section.size} />
                </span>
                <span data-sidebar-label>{section.label}</span>
              </a>
            ))}
          </div>
          <div className="mt-3 h-px bg-line" />
          <div className="mt-3 flex flex-col gap-0.5">
            {rest.map((section) => (
              <a
                key={section.id}
                href={section.href}
                data-file-drop={section.id === "trash" ? "trash" : undefined}
                className={cn(
                  "flex h-7 items-center gap-2 rounded-md px-2 text-[length:var(--type-dense)] leading-[var(--leading-body)]",
                  active === section.id ? "bg-line font-medium text-foreground" : "text-quiet hover:bg-black/4",
                )}
                aria-current={active === section.id ? "page" : undefined}
              >
                <span
                  data-sidebar-icon
                  className={cn(iconColumn, section.glyph === "spark" && "text-primary")}
                  data-hat={section.glyph === "spark" ? "aira-small" : undefined}
                >
                  <SectionIcon glyph={section.glyph} size={section.size} />
                </span>
                <span data-sidebar-label>{section.label}</span>
              </a>
            ))}
          </div>
        </nav>
        {(!realAccount || starred) && (
          <nav aria-labelledby={starredLabel} data-file-drop="starred" className="mt-5 flex flex-col gap-0.5">
            <div
              id={starredLabel}
              className="flex h-7 items-center gap-1 px-2 text-[length:var(--type-caption)] leading-[var(--leading-body)] font-medium text-muted-foreground"
            >
              {productCopy.starred}
              <span className="text-faint">
                <DeckGlyph name="chevron" size={12} />
              </span>
            </div>
            {empty ? (
              <p className="px-2 pt-1 text-[length:var(--type-dense)] leading-[1.45] text-muted-foreground">
                {productCopy.starredEmpty}
              </p>
            ) : starred && realAccount ? (
              starred.map((deck) => (
                <a key={deck.deck} href={deckPath(deck)} className={starredRow}>
                  <StarredRow name={deck.name} product={deck.product} marked={deck.marked} />
                </a>
              ))
            ) : (
              starredFolders.map((folder) => (
                <button key={folder} type="button" className={starredRow}>
                  <StarredRow name={folder} product="deck" marked={false} />
                </button>
              ))
            )}
          </nav>
        )}
        <div className="mt-auto">
          <ChristmasSledge />
          {firstVisit ? (
            <AgentButton {...(realAccount ? { onConnect } : { href: deckRoutes.connectAgent })} />
          ) : (
            settingsTab !== "agents" && <AgentPromo {...(realAccount ? { onConnect, ornaments: false } : {})} />
          )}
          {connecting && <ConnectAgent onClose={() => setConnecting(false)} />}
        </div>
      </aside>
      <main data-decks-main className="min-w-0 flex-1 px-20 pt-8 max-md:px-4 max-md:pt-6">
        {children}
      </main>
    </div>
  )
}
