import { post } from "@/decks/deck-request"
import { settle, showFailed } from "@/components/ui/page-notice"
import { MobileHome } from "@/decks/mobile-home"
import { deckRoutes } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { dropDeck, starDeck } from "@airdesign/live"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { fileWords, homeCopy, productWords } from "@/copy/home-copy"
import { productCopy, starredOf, unstarredOf } from "@/copy/product-copy"
import { AllFiles, AllFilesSkeleton, NoFiles } from "@/decks/all-files"
import { namedIn, starredIn, withDevice, type Deck, type Listing } from "@/decks/home-listing"
import { DeckBrowser } from "@/decks/deck-browser"
import { discardOpenings } from "@/decks/discard-opening"
import { startNewFile } from "@/decks/start-new-file"
import { DeckCard, DeckGrid } from "@/decks/deck-card"
import { clearGridShift, gridShift } from "@/decks/grid-shift"
import { DeckActions, DeckRowMenu } from "@/decks/deck-menu"
import { DeckRow, DeckTableHeader, DeckTableSkeleton } from "@/decks/deck-row"
import { DeckThumbnail } from "@/decks/deck-thumbnail"
import { renameFile } from "@/decks/rename-file"
import { deckNotice } from "@/decks/deck-notice"
import { trashMoves } from "@/decks/trash-moves"
import { EmptyTrashButton, EmptyTrashDialog, RestoreButton, TrashNote } from "@/decks/screens/trash-list"
import { deckTime } from "@/copy/deck-time-copy"
import { addressOf, addressRead, type DeckAddress } from "@/decks/deck-address"
import {
  allDecks,
  deckPath,
  decksMatching,
  marker,
  productOf,
  productsIn,
  recentDecks,
  starredFiles,
} from "@/decks/deck-listing"
import { ProductFilter } from "@/decks/product-filter"
import { useMakeTemplate } from "@/decks/deck-template"
import { signOut } from "@/account/sign-out"
import { tellVideosOpen, useVideosOpen } from "@/lib/new-file"
import { cn } from "@/lib/class-names"

function DeckGridSkeleton({ section, mobile }: { section: HomeSection; mobile: boolean }) {
  const trash = section === "trash"
  return (
    <DeckGrid className={gridLayout(section, mobile)} data-loading="true" aria-busy="true">
      {(trash ? [0, 1, 2] : [0, 1, 2, 3]).map((key) => (
        <article
          key={key}
          className={cn("rounded-[var(--shape-dialog)] bg-canvas p-1.5", mobile && "flex flex-col")}
          aria-hidden="true"
        >
          <div className="px-2.5 pt-2 pb-2.5">
            <div className="flex h-5 items-center">
              <Skeleton tone="line" className="h-4 w-3/5" />
            </div>
            <div className="flex h-4.5 items-center">
              <Skeleton tone="line" className="h-3.5 w-2/5" />
            </div>
          </div>
          <Skeleton
            tone="line"
            className={cn("h-37.5 w-full rounded-[var(--shape-card)]", previewHeight(section, mobile))}
          />
        </article>
      ))}
    </DeckGrid>
  )
}

function gridLayout(section: HomeSection, mobile: boolean) {
  if (mobile) return "mt-4 grid-cols-1 gap-3"
  return section === "trash" ? "mt-6 max-w-none grid-cols-3" : undefined
}

const phoneCards = {
  deck: { shape: "aspect-video", inset: 0 },
  page: { shape: "aspect-square", inset: undefined },
  motion: { shape: "aspect-video", inset: 0 },
} satisfies Record<Product, { readonly shape: string; readonly inset: number | undefined }>

function previewHeight(section: HomeSection, mobile: boolean, product: Product = "deck") {
  if (mobile) return cn("order-first h-auto", phoneCards[product].shape)
  return section === "trash" ? "h-34" : undefined
}

function wordsFor(product: Product | undefined) {
  return product === undefined ? fileWords : productWords[product]
}

function keepAddress(address: DeckAddress) {
  window.history.replaceState(null, "", addressOf(window.location.pathname, address))
}

type HomeSection = "recents" | "all-decks" | "trash"

export const sectionPaths: Record<HomeSection, string> = { recents: "/recents", "all-decks": "/all", trash: "/trash" }

const sectionTitles: Record<HomeSection, string> = {
  recents: "Recents",
  "all-decks": homeCopy.allFiles,
  trash: "Trash",
}

const sectionAt = new Map<string, HomeSection>([
  ["/", "all-decks"],
  ...(Object.keys(sectionPaths) as HomeSection[]).map((section) => [sectionPaths[section], section] as const),
])

export const homeSection = (path: string): HomeSection | undefined => sectionAt.get(path)

export function Home({
  section = "all-decks",
  now = Date.now,
  mobile = false,
  navigate,
  onFirstFile = () => navigate("/s"),
  onListed,
}: {
  section?: HomeSection
  now?: () => number
  mobile?: boolean
  navigate: (path: string) => void
  onFirstFile?: () => void
  onListed?: () => void
}) {
  const trash = section === "trash"
  const template = useMakeTemplate((deck) => navigate(`/s/${deck}`))
  const [listing, setListing] = useState<Listing | null>(null)
  const withVideos = useVideosOpen()
  const [unavailable, setUnavailable] = useState(false)
  const [deleting, setDeleting] = useState<Deck[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)
  const [said, setSaid] = useState("")
  const result = useRef("")
  const listFailed = useRef(false)
  const asks = useRef(0)
  const [query, setQuery] = useState(() => addressRead(window.location.search).query)
  const [typed, setTyped] = useState<string | null>(() => (query.trim() === "" ? null : query))
  const [asked, setAsked] = useState(() => addressRead(window.location.search).product)
  const listView = !mobile && addressRead(window.location.search).list
  const wall = section === "all-decks" && !listView
  const grid = useRef<HTMLDivElement>(null)
  const listed = listing !== null || unavailable
  useEffect(() => {
    if (listed) onListed?.()
  }, [listed, onListed])
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    const clear = () => clearGridShift(grid.current)
    reduce.addEventListener("change", clear)
    return () => {
      reduce.removeEventListener("change", clear)
      clear()
    }
  }, [query, listView, section])

  async function refresh(shiftAt?: string) {
    const ask = ++asks.current
    try {
      const result = await post(deckRoutes.list.path, {})
      if (ask !== asks.current) return
      if (result.ok) {
        tellVideosOpen(result.account)
        const hidden = await discardOpenings()
        const visible = {
          ...result,
          decks: result.decks.filter((deck: Deck) => !hidden.has(deck.deck)),
          trash: result.trash.filter((deck: Deck) => !hidden.has(deck.deck)),
        }
        const next = mobile ? visible : await withDevice(visible)
        if (ask !== asks.current) return
        const change = () => setListing(next)
        if (shiftAt === window.location.href && (!listView || trash)) gridShift(() => grid.current, change)
        else {
          clearGridShift(grid.current)
          change()
        }
        setUnavailable(false)
      } else if (result.refusal !== "session") setUnavailable(true)
    } catch {
      if (ask === asks.current) setUnavailable(true)
    }
  }
  useEffect(() => {
    void refresh()
    const focused = () => void refresh()
    window.addEventListener("focus", focused)
    return () => window.removeEventListener("focus", focused)
  }, [])
  useEffect(() => {
    if (unavailable) {
      listFailed.current = true
      return
    }
    if (!listFailed.current) return
    listFailed.current = false
    if (document.activeElement !== document.body) return
    const heading = document.querySelector("h1")
    if (heading instanceof HTMLElement) {
      heading.tabIndex = -1
      heading.focus()
    }
  }, [unavailable])

  function search(next: string) {
    setSaid("")
    setQuery(next)
    setTyped(next)
    setAsked(address.product)
    keepAddress({ ...address, query: next })
  }

  function choose(next: Product | undefined) {
    setAsked(next)
    setSaid(wordsFor(next).foundOf(shown(next).length))
    keepAddress({ ...address, product: next })
  }

  const { move, restore } = trashMoves(refresh)
  const newVideo = () => startNewFile(navigate)({ product: "motion" })

  function star(deck: Deck) {
    const starred = deck.starred !== true
    setListing((shown) => shown && starredIn(shown, deck.deck, starred))
    setSaid(starred ? starredOf(deck.name) : unstarredOf(deck.name))
    void starDeck(deck.deck, starred).catch(() => undefined)
  }

  async function rename(deck: Deck, name: string) {
    const key = `rename-${deck.deck}`
    settle(key)
    setListing((shown) => shown && namedIn(shown, deck.deck, name))
    const answer = await renameFile(deck.deck, name, deck.name)
    if (answer === undefined) return
    if (answer.ok) {
      await refresh()
      return
    }
    setListing((shown) => shown && namedIn(shown, deck.deck, answer.saved, name))
    showFailed(key, deckNotice(deck, "renameFailed"), () => void rename({ ...deck, name: answer.saved }, name))
  }

  const loading = listing === null && !unavailable
  const held = (trash ? listing?.trash : listing?.decks) ?? []
  const searching = query.trim() !== ""
  const everyFile = [...(listing?.decks ?? []), ...(listing?.trash ?? [])]
  const mark = marker(everyFile)
  const choices = productsIn(everyFile)
  const filters = !trash && choices.length > 1
  const product = filters ? choices.find((choice) => choice === asked) : undefined
  const address: DeckAddress = { list: listView, query, product: listing === null ? asked : product }
  function shown(of: Product | undefined): Deck[] {
    const made = of === undefined ? held : held.filter((deck) => productOf(deck) === of)
    const ordered = trash ? made : section === "recents" && !searching ? recentDecks(made) : allDecks(made)
    return decksMatching(ordered, query)
  }
  const decks = shown(product)
  const noMatch = listing !== null && searching && held.length > 0 && decks.length === 0
  const allInTrash = product !== undefined && !searching && held.length > 0 && decks.length === 0
  const firstVisit = listing !== null && !trash && held.length === 0 && listing.trash.length === 0
  const noDecks = listing !== null && !trash && held.length === 0
  const showGrid = !listView || trash
  result.current = noDecks
    ? productCopy.noDecksTitle
    : noMatch
      ? wordsFor(product).noMatchTitleOf(query.trim())
      : wordsFor(product).foundOf(decks.length)
  const loaded = listing !== null
  useEffect(() => {
    if (typed === null || typed.trim() === "" || !loaded || unavailable) return
    const timer = window.setTimeout(() => setSaid(result.current), 300)
    return () => window.clearTimeout(timer)
  }, [typed, loaded, unavailable])
  const filter = filters && !noDecks && (
    <ProductFilter products={choices} chosen={product} mobile={mobile} onChoose={choose} />
  )
  const best = decks[0]
  const noMatchCard = noMatch && (
    <div className={wall ? undefined : "mt-8"}>
      <Card
        className="w-full"
        title={wordsFor(product).noMatchTitleOf(query.trim())}
        description={productCopy.noMatchBody}
        actions={
          <Button variant="outline-field" size="sm" onClick={() => search("")}>
            {productCopy.clearSearch}
          </Button>
        }
      />
    </div>
  )
  const content = (
    <>
      {trash && <TrashNote />}
      {unavailable && (
        <div className="mt-8" role="alert">
          <Card
            className="w-full"
            title={productCopy.decksFailedTitle}
            description={productCopy.decksFailedBody}
            actions={
              <Button variant="outline-field" size="sm" onClick={() => void refresh()}>
                {productCopy.payTryAgain}
              </Button>
            }
          />
        </div>
      )}
      {loading && wall && <AllFilesSkeleton mobile={mobile} />}
      {loading && !wall && (!listView || trash) && <DeckGridSkeleton section={section} mobile={mobile} />}
      {loading && listView && !trash && <DeckTableSkeleton />}
      {noDecks && <NoFiles mobile={mobile} onMake={section === "all-decks" && !mobile ? onFirstFile : undefined} />}
      {listing !== null && showGrid && !wall && !noDecks && !noMatch && !allInTrash && (
        <DeckGrid ref={grid} className={gridLayout(section, mobile)}>
          {!listView || trash
            ? decks.map((deck) => (
                <DeckCard
                  key={deck.deck}
                  deck={deck.deck}
                  name={deck.name}
                  mark={mark(deck)}
                  edited={
                    trash ? deckTime(deck.trashed ?? deck.edited, now()).trash : deckTime(deck.edited, now()).card
                  }
                  href={trash ? undefined : deckPath(deck)}
                  className={
                    mobile
                      ? "flex flex-col [&_a]:touch-manipulation [&_a]:select-none [&_a]:[-webkit-tap-highlight-color:transparent] [&_a]:active:bg-black/4"
                      : undefined
                  }
                  titleClassName={mobile ? "h-6 text-base leading-6 font-semibold" : undefined}
                  previewClassName={previewHeight(section, mobile, productOf(deck))}
                  preview={
                    <DeckThumbnail
                      deck={deck.deck}
                      rev={deck.doom.rev}
                      name={deck.name}
                      inset={mobile ? phoneCards[productOf(deck)].inset : undefined}
                    />
                  }
                  action={
                    mobile ? undefined : trash ? (
                      <RestoreButton onClick={(pointer) => void restore([deck], deck, pointer)} />
                    ) : (
                      <DeckActions
                        name={deck.name}
                        starred={deck.starred === true}
                        onStar={() => star(deck)}
                        onTrash={(pointer) => void move([deck], deck, true, pointer)}
                        onMakeTemplate={() => void template.make(deck.deck, productOf(deck))}
                      />
                    )
                  }
                />
              ))
            : null}
        </DeckGrid>
      )}
      {listing !== null && wall && !noDecks && !allInTrash && (
        <AllFiles
          files={decks}
          trash={listing.trash}
          query={query}
          mobile={mobile}
          now={now}
          mark={mark}
          empty={noMatchCard}
          onStar={star}
          onTrash={move}
          onMakeTemplate={(deck) => void template.make(deck.deck, productOf(deck))}
          onRename={(deck, name) => void rename(deck, name)}
        />
      )}
      {!wall && noMatchCard}
      {allInTrash && (
        <div className="mt-8">
          <Card
            className="w-full"
            title={productWords[product].allInTrashTitle}
            description={productWords[product].allInTrashBody}
            actions={
              <Button variant="outline-field" size="sm" onClick={() => choose(undefined)}>
                {homeCopy.showAllFiles}
              </Button>
            }
          />
        </div>
      )}
      {listView && !trash && listing !== null && !noDecks && !noMatch && !allInTrash && (
        <div className="mt-12">
          <DeckTableHeader sortMarks={false} />
          {decks.map((deck) => (
            <DeckRowMenu
              key={deck.deck}
              name={deck.name}
              starred={deck.starred === true}
              onStar={() => star(deck)}
              onTrash={(pointer) => void move([deck], deck, true, pointer)}
              onMakeTemplate={() => void template.make(deck.deck, productOf(deck))}
            >
              <DeckRow
                name={deck.name}
                mark={mark(deck)}
                edited={deckTime(deck.edited, now()).row}
                created={deckTime(deck.created, now()).created}
                preview={<DeckThumbnail deck={deck.deck} rev={deck.doom.rev} name={deck.name} inset={0} />}
                href={deckPath(deck)}
              />
            </DeckRowMenu>
          ))}
        </div>
      )}
      {deleting && (
        <EmptyTrashDialog
          count={deleting.length}
          busy={busy}
          onCancel={() => {
            if (busy) return
            setDeleting(null)
            setDeleteFailed(false)
          }}
          onConfirm={() => {
            setBusy(true)
            setDeleteFailed(false)
            void post(deckRoutes.delete.path, { decks: deleting.map((deck) => deck.deck) })
              .catch(() => ({ ok: false }))
              .then(async (result) => {
                if (!result.ok) {
                  setDeleteFailed(true)
                  return
                }
                await Promise.all(deleting.map((deck) => dropDeck(deck.deck).catch(() => undefined)))
                setDeleting(null)
                await refresh()
              })
              .finally(() => setBusy(false))
          }}
        >
          {deleteFailed ? (
            <p
              role="alert"
              className="mt-3 text-[length:var(--type-dense)] leading-[var(--leading-body)] text-danger-text"
            >
              {productCopy.deleteFailed}
            </p>
          ) : null}
        </EmptyTrashDialog>
      )}
      <p role="status" className="sr-only">
        {said}
      </p>
    </>
  )
  if (mobile)
    return (
      <MobileHome
        section={section}
        filter={filter}
        email={listing?.account.email ?? ""}
        query={query}
        onSearch={search}
        onSignOut={() => void signOut()}
        onNew={withVideos ? newVideo : undefined}
      >
        {content}
      </MobileHome>
    )
  return (
    <DeckBrowser
      title={sectionTitles[section]}
      filter={filter}
      active={section}
      account={listing?.account ?? { email: "" }}
      firstVisit={firstVisit}
      view={listView ? "list" : "grid"}
      links={{
        grid: addressOf(sectionPaths[section], { ...address, list: false }),
        list: addressOf(sectionPaths[section], { ...address, list: true }),
      }}
      search={{
        value: query,
        onChange: search,
        onOpen: wall && searching && best !== undefined ? () => navigate(deckPath(best)) : undefined,
      }}
      starred={listing === null ? undefined : starredFiles(listing.decks, listing.trash)}
      newFile={{ onNew: startNewFile(navigate) }}
      onSignOut={() => void signOut()}
      onNavigate={navigate}
      trailing={
        trash ? <EmptyTrashButton disabled={decks.length === 0} onClick={() => setDeleting([...decks])} /> : undefined
      }
    >
      {content}
    </DeckBrowser>
  )
}
