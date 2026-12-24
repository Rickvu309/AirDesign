import * as doom from "@airdesign/doom"
import { openDoomView, type DoomRemote, type DoomView } from "@airdesign/live"
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { Skeleton } from "@/components/ui/skeleton"
import { deckViewCopy } from "@/copy/deck-view-copy"
import { slideViewCopy } from "@/copy/slide-view-copy"
import { productCopy } from "@/copy/product-copy"
import { useAssetUrls, type AssetSource } from "@/editing/use-asset-urls"
import { useSlideScreenshots } from "@/editing/use-slide-screenshots"
import { composing } from "@/lib/composing"
import { slideNumber } from "@/lib/slide-numbering"
import { appUrl } from "./app-url"
import type { ChatHost, HostContext, Shown, Viewed } from "./chat-host"
import { DeckStage } from "./deck-stage"
import { OpenLink, opener } from "./open-link"
import type { Reviewed } from "./note-message"
import { NotesLine } from "./notes-line"
import { SlidePager } from "./slide-pager"
import { useViewDeck } from "./use-view-deck"
import { fitWidth, stepOf, useRoom, ViewSlide } from "./view-slide"
import { OpenProduct, useOpenProduct } from "@/lib/open-product"
import "./deck-view.css"

export type Shell = {
  readonly openLink?: (url: string) => void
  readonly fitHeight?: (height: number) => void
  readonly tellModel?: (viewed: Viewed) => void
  readonly say?: (text: string) => Promise<boolean>
  readonly closed?: AbortSignal
  readonly resting?: boolean
  readonly displayMode?: HostContext["displayMode"]
  readonly canFullscreen?: boolean
  readonly requestDisplayMode?: ChatHost["requestDisplayMode"]
  readonly safeAreaInsets?: HostContext["safeAreaInsets"]
}

function padding(insets: HostContext["safeAreaInsets"]) {
  if (insets === undefined) return undefined
  const { top, right, bottom, left } = insets
  return { paddingTop: top, paddingRight: right, paddingBottom: bottom, paddingLeft: left }
}

const tallestSheet = 560

const sheetMargin = 32

type Picked = { readonly slide: doom.NodeId; readonly layers: readonly doom.NodeId[] }

function Selection({
  name,
  count,
  onClear,
}: {
  readonly name: string | undefined
  readonly count: number
  readonly onClear: () => void
}) {
  return (
    <div
      className="flex h-7 min-w-0 items-center gap-2 rounded-lg bg-(--deck-view-room) pr-0.5 pl-2.5"
      data-view-selection
    >
      <span aria-hidden="true" className="size-2 shrink-0 rounded-xs border-2 border-(--deck-view-accent)" />
      <span role="status" className="min-w-0 truncate text-xs" title={name}>
        {name ? (
          <>
            <span className="sr-only">{deckViewCopy.selectedLayer} </span>
            <span className="font-medium">{name}</span>
          </>
        ) : (
          <span className="font-medium">{deckViewCopy.layersSelected(count)}</span>
        )}
        <span className="text-(--deck-view-quiet)">{deckViewCopy.sharedWithChat}</span>
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="size-6"
        aria-label={deckViewCopy.clearSelection}
        aria-keyshortcuts={deckViewCopy.keys.clear}
        onClick={onClear}
      >
        <EditorIcon name="x" size={14} strokeWidth={2} />
      </Button>
    </div>
  )
}

function ShownDeck({
  id,
  client,
  shown,
  shell,
  source,
}: {
  readonly id: string
  readonly client: DoomView
  readonly shown: Shown
  readonly shell: Shell
  readonly source: AssetSource | undefined
}) {
  const view = useSyncExternalStore(client.subscribe, client.view)
  const assets = useAssetUrls(id, view, source)
  useSlideScreenshots(client, assets.assetUrl)
  const slides = doom.slidesOf(view).map((slide) => slide.id)
  const [chosen, setChosen] = useState<doom.NodeId | undefined>(undefined)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [reviewed, setReviewed] = useState<Reviewed>({
    notes: [],
    made: 0,
    last: "none",
    open: null,
    follows: null,
    turn: 0,
  })
  useEffect(() => {
    if (shown.slide !== undefined) setChosen(shown.slide as doom.NodeId)
  }, [shown])
  const at = Math.max(0, chosen === undefined ? 0 : slides.indexOf(chosen))
  const slide = slides[at]
  const { tellModel, say, fitHeight, requestDisplayMode } = shell
  const fullscreen = shell.displayMode === "fullscreen"
  const card = fitHeight !== undefined && !fullscreen
  const locked = shell.resting === true && (card || say === undefined)
  const layers =
    !locked && picked !== null && picked.slide === slide
      ? picked.layers.filter((id) => doom.slideOf(view, id) === slide)
      : []
  useEffect(() => client.reportSelection(slide && { slide, ids: layers }))
  const name = doom.deckName(view)
  const choose = (index: number) => {
    const next = slides[index]
    if (next === undefined) return
    setChosen(next)
    setPicked(null)
    tellModel?.({ deck: id, slide: next, slideNumber: slideNumber(index), selected: [] })
  }
  const pick =
    (tellModel ?? (card ? undefined : say)) === undefined || slide === undefined || locked
      ? undefined
      : (layers: readonly doom.NodeId[]) => {
          setPicked(layers.length === 0 ? null : { slide, layers })
          tellModel?.({ deck: id, slide, slideNumber: slideNumber(at), selected: layers })
        }

  return (
    <OpenProduct value={doom.deckProduct(view)}>
      {(say !== undefined || reviewed.turn > 0) && <NotesLine {...{ deck: id, reviewed, setReviewed }} />}
      {card ? (
        <DeckCard
          view={view}
          id={id}
          name={name}
          slides={slides}
          at={at}
          choose={choose}
          layers={layers}
          pick={pick}
          assetUrl={assets.assetUrl}
          shell={shell}
          fitHeight={fitHeight}
        />
      ) : (
        <DeckStage
          caught={client.caught}
          view={view}
          id={id}
          name={name}
          slides={slides}
          at={at}
          choose={choose}
          layers={layers}
          pick={pick}
          review={say === undefined ? undefined : { reviewed, setReviewed, say, source, held: shell.resting }}
          assetUrl={assets.assetUrl}
          openLink={shell.openLink}
          insets={fullscreen ? padding(shell.safeAreaInsets) : undefined}
          exitFullscreen={
            fullscreen && requestDisplayMode !== undefined ? () => void requestDisplayMode("inline") : undefined
          }
        />
      )}
    </OpenProduct>
  )
}

function DeckCard({
  view,
  id,
  name,
  slides,
  at,
  choose: chooseSlide,
  layers,
  pick,
  assetUrl,
  shell,
  fitHeight,
}: {
  readonly view: doom.Doom
  readonly id: string
  readonly name: string
  readonly slides: readonly doom.NodeId[]
  readonly at: number
  readonly choose: (index: number) => void
  readonly layers: readonly doom.NodeId[]
  readonly pick: ((layers: readonly doom.NodeId[]) => void) | undefined
  readonly assetUrl: (name: string) => string | undefined
  readonly shell: Shell
  readonly fitHeight: (height: number) => void
}) {
  const product = useOpenProduct()
  const { requestDisplayMode } = shell
  const slide = slides[at]
  const [firstLayer] = layers
  const layerName =
    firstLayer !== undefined && layers.length === 1 ? doom.propOf(view.nodes.get(firstLayer), "name") : undefined
  const [stage, room] = useRoom("card")
  const bar = useRef<HTMLDivElement>(null)
  const selection = useRef<HTMLDivElement>(null)
  const restoreStage = () => {
    if (selection.current?.contains(document.activeElement)) stage.current?.focus({ preventScroll: true })
  }
  const choose = (index: number) => {
    restoreStage()
    chooseSlide(index)
  }
  const { size } = doom.deckOf(view)
  const tall = size.h >= size.w
  const whole = Math.round(((room?.width ?? 0) * size.h) / size.w)
  const many = slides.length > 1

  useLayoutEffect(() => {
    if (whole > 0) fitHeight((tall ? Math.min(whole, tallestSheet) : whole) + (bar.current?.offsetHeight ?? 0))
  }, [fitHeight, whole, tall])

  const clear = () => {
    restoreStage()
    pick?.([])
  }
  const step = (event: KeyboardEvent<HTMLDivElement>) => {
    if (composing(event) || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey)
      return
    if (event.key === "Escape") {
      if (layers.length > 0) {
        event.preventDefault()
        clear()
      }
      return
    }
    if (!many) return
    const next = stepOf(event.key, at, slides.length)
    if (next === null) return
    event.preventDefault()
    if (next !== at) choose(next)
  }

  const sheet = tall && room !== null && room.height < whole
  const width = room === null ? 0 : fitWidth(room, size, sheet ? sheetMargin : 0)
  return (
    <div
      className="deck-view flex h-dvh flex-col"
      data-deck-view-ready={id}
      data-deck-view-look="card"
      onKeyDown={step}
    >
      <main
        ref={stage}
        tabIndex={0}
        aria-label={slideViewCopy[product].slide}
        aria-keyshortcuts={many ? deckViewCopy.keys.slide : undefined}
        className="relative flex min-h-0 flex-1 items-center justify-center focus-visible:-outline-offset-2"
        onClick={(event) => {
          if (event.target === event.currentTarget) pick?.([])
        }}
      >
        {slide !== undefined && width > 0 ? (
          <ViewSlide
            view={view}
            slide={slide}
            width={width}
            assetUrl={assetUrl}
            picked={layers}
            onPick={pick}
            className={sheet && "deck-view-paper"}
          />
        ) : null}
      </main>
      <div ref={bar} className="deck-view-bar flex h-10 shrink-0 items-center gap-1 border-t pr-1.5 pl-3">
        <div ref={selection} className="flex min-w-0 flex-1 items-center">
          {layers.length > 0 ? (
            <Selection name={layerName} count={layers.length} onClear={clear} />
          ) : (
            <h1 className="min-w-0 truncate text-[length:var(--type-dense)] font-medium" title={name}>
              {name}
            </h1>
          )}
        </div>
        {many && <SlidePager look="card" at={at} count={slides.length} onChoose={choose} />}
        {shell.canFullscreen && requestDisplayMode !== undefined && (
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={deckViewCopy.fullscreen}
            title={deckViewCopy.fullscreen}
            onClick={() => void requestDisplayMode("fullscreen")}
          >
            <EditorIcon name="fullscreen" strokeWidth={2} />
          </Button>
        )}
        <OpenLink href={appUrl(`/s/${id}`)} openLink={shell.openLink} />
      </div>
    </div>
  )
}

function Closed({
  title,
  body,
  children,
}: {
  readonly title: string
  readonly body: string
  readonly children: ReactNode
}) {
  return (
    <div className="deck-view flex h-dvh flex-col items-center justify-center px-6 text-center" data-deck-view-closed>
      <h1 className="text-[length:var(--type-title)] leading-8 font-medium tracking-page-title">{title}</h1>
      <p className="mt-2 max-w-sm text-[length:var(--type-body)] leading-[var(--leading-body)] text-(--deck-view-quiet)">
        {body}
      </p>
      {children}
    </div>
  )
}

function Away({
  title,
  body,
  action,
  path,
  shell,
}: {
  readonly title: string
  readonly body: string
  readonly action: string
  readonly path: string
  readonly shell: Shell
}) {
  return (
    <Closed title={title} body={body}>
      <a
        href={appUrl(path)}
        target="_blank"
        rel="noreferrer"
        onClick={opener(shell.openLink)}
        className={buttonVariants({ size: "lg", className: "mt-6 h-9 px-3.5" })}
      >
        {action}
      </a>
    </Closed>
  )
}

function OutdatedPill({ id, shell }: { readonly id: string; readonly shell: Shell }) {
  return (
    <div role="status" className="deck-view deck-view-outdated" data-view-outdated>
      {deckViewCopy.outdated}
      <a href={appUrl(`/s/${id}`)} target="_blank" rel="noreferrer" onClick={opener(shell.openLink)}>
        {deckViewCopy.openInAirDesign}
      </a>
    </div>
  )
}

function Unavailable({ retried, onRetry }: { readonly retried: boolean; readonly onRetry: () => void }) {
  return (
    <Closed title={productCopy.deckOpenFailed} body={productCopy.decksFailedBody}>
      <Button type="button" size="lg" className="mt-6" autoFocus={retried} onClick={onRetry}>
        {productCopy.payTryAgain}
      </Button>
    </Closed>
  )
}

export function OpeningDeck() {
  return (
    <div className="deck-view" role="status" aria-busy="true">
      <span className="sr-only">{deckViewCopy.opening}</span>
      <Skeleton className="h-dvh" />
    </div>
  )
}

function OpenDeck({
  shown,
  remote,
  shell,
  source,
  retried,
  onRetry,
}: {
  readonly shown: Shown
  readonly remote: DoomRemote
  readonly shell: Shell
  readonly source: AssetSource | undefined
  readonly retried: boolean
  readonly onRetry: () => void
}) {
  const opening = useViewDeck(shown.deck, remote, openDoomView, shell.closed)
  if (opening.status === "ready")
    return (
      <>
        <ShownDeck id={shown.deck} client={opening.deck} shown={shown} shell={shell} source={source} />
        {opening.outdated && <OutdatedPill id={shown.deck} shell={shell} />}
      </>
    )
  if (opening.status === "loading") return <OpeningDeck />
  if (opening.status === "unavailable") return <Unavailable retried={retried} onRetry={onRetry} />
  return opening.status === "newer" ? (
    <Away
      title={deckViewCopy.outdated}
      body={productCopy.newerVersionPage}
      action={deckViewCopy.openInAirDesign}
      path={`/s/${shown.deck}`}
      shell={shell}
    />
  ) : (
    <Away
      title={productCopy.deckNotFoundTitle}
      body={productCopy.deckNotFoundBody}
      action={productCopy.goToDecks}
      path="/"
      shell={shell}
    />
  )
}

export function DeckView({
  shown,
  remote,
  shell = {},
  source,
}: {
  readonly shown: Shown
  readonly remote: DoomRemote
  readonly shell?: Shell
  readonly source?: AssetSource | undefined
}) {
  const [attempt, setAttempt] = useState(0)
  return (
    <OpenDeck
      key={attempt}
      shown={shown}
      remote={remote}
      shell={shell}
      source={source}
      retried={attempt > 0}
      onRetry={() => setAttempt((current) => current + 1)}
    />
  )
}
