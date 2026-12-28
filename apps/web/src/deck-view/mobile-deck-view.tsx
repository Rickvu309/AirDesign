import * as doom from "@airdesign/doom"
import { createDoomDeck, httpDoomRemote, openDoomDeck, type DoomDeck, type DoomRemote } from "@airdesign/live"
import { RotateCwSquare } from "lucide-react"
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ComponentType,
  type KeyboardEvent,
  type ReactNode,
  type PointerEvent,
} from "react"
import { leaveSizeOnAuto } from "@/aira/auto-size"
import { AiraDeckPanel, type SlidePicture } from "@/aira/aira-deck-panel"
import type { AiraTarget } from "@/aira/aira-target"
import { ActionPill } from "@/components/ui/action-pill"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { Skeleton } from "@/components/ui/skeleton"
import { airaFileCopy } from "@/copy/aira-copy"
import { deckViewCopy, emptyDeckViewCopy } from "@/copy/deck-view-copy"
import { pageLoadCopy } from "@/copy/page-load-copy"
import { productCopy } from "@/copy/product-copy"
import { slideViewCopy } from "@/copy/slide-view-copy"
import { useDrawingsAhead } from "@/editing/next-pictures"
import { useSmallFirstUrls } from "@/editing/use-asset-urls"
import { useEditingNow } from "@/editing/use-editing-now"
import { useSlideScreenshots } from "@/editing/use-slide-screenshots"
import { cn } from "@/lib/class-names"
import { useDoomSlice } from "@/lib/doom-slice"
import { composing } from "@/lib/composing"
import { forgetOnceEdited, noteOpeningDeck } from "@/lib/first-request"
import { autoSized, leaveClosedVideo, newFileStart } from "@/lib/new-file"
import { browserRecovery, recovered } from "@/lib/page-load"
import { replaceDeckAddress, slideAddressOf, slideAddressRead } from "@/lib/slide-address"
import { canEditSideways } from "@/lib/screen-layout"
import { slideNumber } from "@/lib/slide-numbering"
import { reloadOnce, useNewerReload } from "@/lib/newer-build"
import { usePageMark } from "@/lib/page-mark"
import { DeckSaveLine } from "./deck-save-line"
import { GuestPage } from "@/editor/guest-page"
import { PhonePhoto, usePhonePhoto } from "@/editor/phone-photo"
import { PhoneSlideGrid } from "./phone-slide-grid"
import { roundButton, SlidePager } from "./slide-pager"
import type { PhoneFilm } from "./phone-film"
import { useSlideArrival } from "./use-slide-arrival"
import { useViewDeck, type OpenDeck as Opens } from "./use-view-deck"
import { fitWidth, phoneSpace, stepOf, useRoom, ViewSlide } from "./view-slide"
import { OpenProduct } from "@/lib/open-product"

const sharedRemote = httpDoomRemote()

const ChatSlide: SlidePicture = (props) => <ViewSlide {...props} picked={[]} onPick={undefined} />

function deckListAddress() {
  if (!URL.canParse(document.referrer)) return "/"
  const from = new URL(document.referrer)
  return from.origin === window.location.origin && ["/", "/all", "/recents"].includes(from.pathname)
    ? `${from.pathname}${from.search}`
    : "/"
}

function PhoneHeader({
  back,
  children,
  end,
}: {
  readonly back: string
  readonly children?: ReactNode
  readonly end?: ReactNode
}) {
  return (
    <header
      className={cn(
        "flex shrink-0 items-center gap-1 border-b border-line bg-background pt-[max(0.25rem,env(safe-area-inset-top))] pb-1",
        phoneSpace,
      )}
    >
      <a
        href={deckListAddress()}
        aria-label={back}
        className="relative z-10 -ml-2 flex size-12 shrink-0 touch-manipulation items-center justify-center rounded-full text-foreground select-none [-webkit-tap-highlight-color:transparent] active:bg-line"
      >
        <EditorIcon name="chevl" size={22} />
      </a>
      <div className="flex min-w-0 flex-1 flex-col items-center">{children}</div>
      <span className="-mr-2 flex size-12 shrink-0 items-center justify-center">{end}</span>
    </header>
  )
}

function DeckHead({ client, end }: { readonly client: DoomDeck; readonly end?: ReactNode }) {
  const name = useDoomSlice(client, doom.deckName)
  return (
    <PhoneHeader back={deckViewCopy.back} end={end}>
      <h1 className="w-full truncate text-center text-base leading-6 font-semibold" title={name}>
        {name}
      </h1>
      <DeckSaveLine client={client} />
    </PhoneHeader>
  )
}

function PhoneNewer({ client }: { readonly client: DoomDeck }) {
  return (
    <div className={cn("absolute inset-x-0 top-3 z-10 flex justify-center", phoneSpace)} data-phone-newer>
      <ActionPill
        text={productCopy.newerVersion}
        action={productCopy.reload}
        onAct={() => void client.saved().then(() => window.location.reload())}
      />
    </div>
  )
}

const FilmLost = () => (
  <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
    <p role="alert" className="text-balance">
      {pageLoadCopy.failed}
    </p>
    <Button type="button" className="h-11" onClick={() => window.location.reload()}>
      {productCopy.reload}
    </Button>
  </main>
)

const reported = browserRecovery((error) => window.reportError(error))
const FilmView = lazy(async (): Promise<{ default: ComponentType<ComponentProps<typeof PhoneFilm>> }> => ({
  default: (await recovered(() => import("./phone-film").then((module) => module.PhoneFilm), reported)) ?? FilmLost,
}))

const openEditable: Opens<DoomDeck> = async (remote, id) => {
  const opened = await openDoomDeck(remote, id)
  if (!opened.ok) return opened
  forgetOnceEdited(opened.deck)
  void opened.deck.sync()
  return opened
}

const making =
  (onFull: () => void): Opens<DoomDeck> =>
  async (remote, id) => {
    const start = newFileStart(window.location.search)
    noteOpeningDeck(id)
    const made = await createDoomDeck(remote, id, { start })
    if (!made.ok) {
      if (made.refusal === "limit") onFull()
      leaveClosedVideo(start, made.refusal)
      return made
    }
    if (autoSized(start)) leaveSizeOnAuto(id)
    forgetOnceEdited(made.deck)
    replaceDeckAddress(window.history, window.location, id)
    void made.deck.sync()
    return made
  }

const reloadNewer = () => void reloadOnce()

type Shown = {
  readonly client: DoomDeck
  readonly chosen: string | null
  readonly onChoose: (slide: doom.NodeId) => void
}

function FilmLayout(shown: Shown) {
  const [busy, setBusy] = useState(false)
  const [head, setHead] = useState<HTMLElement | null>(null)
  const stuck = useNewerReload(shown.client, busy)
  return (
    <OpenProduct value="motion">
      <DeckHead client={shown.client} end={<span ref={setHead} />} />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <Suspense fallback={<div aria-busy="true" className="flex-1" />}>
          <FilmView {...shown} Slide={ChatSlide} head={head} onBusy={setBusy} />
        </Suspense>
        {stuck ? <PhoneNewer client={shown.client} /> : null}
      </div>
    </OpenProduct>
  )
}

function AiraLayout({
  client,
  product,
  chosen,
  onChoose,
  focusOnOpen,
  now = Date.now,
}: Shown & {
  readonly product: Exclude<doom.Product, "motion">
  readonly focusOnOpen: boolean
  readonly now?: () => number
}) {
  const view = useSyncExternalStore(client.subscribe, client.view)
  const [working, setWorking] = useState(false)
  const stuck = useNewerReload(client, working)
  const slides = useMemo(() => doom.slidesOf(view).map((slide) => slide.id), [view])
  const at = Math.max(
    0,
    slides.findIndex((slide) => slide === chosen),
  )
  const shown = slides[at]
  const assets = useSmallFirstUrls(client.deck, view, shown)
  const { assetUrl, paintUrl, thumbAt } = assets
  useSlideScreenshots(client, assetUrl, undefined, assets)
  useDrawingsAhead(assets.lead, client.view, slides, at, false)
  const [grid, setGrid] = useState(false)
  const [stage, room] = useRoom("aira")
  const glow = useRef<HTMLDivElement>(null)
  useSlideArrival(glow, view, client.caught)
  const editingRuns = useEditingNow(client, now)
  useEffect(() => {
    if (focusOnOpen) stage.current?.focus({ preventScroll: true })
  }, [focusOnOpen, stage])
  const swipe = useRef<{ readonly pointer: number; readonly x: number; readonly y: number } | null>(null)
  const photo = usePhonePhoto(client, view, shown, assets.landed)
  const { size } = doom.deckOf(view)
  const width = room === null ? 0 : fitWidth(room, size, 0, 16)
  const sideways = canEditSideways()
  const target = useMemo<AiraTarget | undefined>(
    () =>
      shown === undefined
        ? undefined
        : { label: airaFileCopy[product].targetSlide(slideNumber(at)), slides: [shown], layers: [] },
    [shown, at, product],
  )

  function choose(index: number) {
    const next = slides[index]
    if (next !== undefined && index !== at) onChoose(next)
  }

  function startSwipe(event: PointerEvent) {
    if (event.pointerType !== "touch") return
    swipe.current = event.isPrimary ? { pointer: event.pointerId, x: event.clientX, y: event.clientY } : null
  }

  function endSwipe(event: PointerEvent) {
    const from = swipe.current
    swipe.current = null
    if (from === null || from.pointer !== event.pointerId) return
    const dx = event.clientX - from.x
    const dy = event.clientY - from.y
    if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.25) choose(at + (dx < 0 ? 1 : -1))
  }

  function step(event: KeyboardEvent) {
    if (composing(event) || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey)
      return
    const next = stepOf(event.key, at, slides.length)
    if (next === null) return
    event.preventDefault()
    choose(next)
  }

  return (
    <OpenProduct value={product}>
      <DeckHead
        client={client}
        end={
          slides.length > 1 ? (
            <Button
              variant="ghost"
              size="icon"
              className={roundButton}
              aria-label={slideViewCopy[product].gridView}
              aria-pressed={grid}
              data-phone-grid-button
              onClick={() => setGrid((open) => !open)}
            >
              <EditorIcon name={grid ? "slide" : "grid"} size={22} />
            </Button>
          ) : null
        }
      />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className={cn("flex shrink-0 flex-col bg-canvas", phoneSpace)} data-phone-slide>
          <main
            ref={stage}
            className="flex min-w-0 items-end justify-center outline-hidden [touch-action:pan-y_pinch-zoom]"
            style={{
              height: `max(6rem, min(calc((100vw - 2rem) * ${String(size.h / size.w)} + 1rem), ${sideways ? "calc(45dvh - 2rem)" : "45dvh"}, calc(100dvh - 24rem)))`,
            }}
            tabIndex={0}
            aria-label={slideViewCopy[product].slide}
            aria-keyshortcuts={slides.length > 1 ? deckViewCopy.keys.slide : undefined}
            onKeyDown={step}
            onPointerDown={startSwipe}
            onPointerUp={endSwipe}
            onPointerCancel={() => {
              swipe.current = null
            }}
          >
            {shown === undefined ? (
              <p className="self-center text-sm text-muted-foreground">{emptyDeckViewCopy[product]}</p>
            ) : width > 0 ? (
              <div ref={photo.slideBox} className="relative">
                <ViewSlide
                  view={photo.shown}
                  slide={shown}
                  width={width}
                  assetUrl={paintUrl}
                  picked={photo.picked}
                  onPick={photo.onPick}
                  pickFrom={photo.pickFrom}
                  className="rounded-xs shadow-[0_0_0_1px_var(--black-10),0_3px_8px_var(--black-5)]"
                />
                <div ref={glow} aria-hidden="true" data-slide-glow className="pointer-events-none absolute inset-0" />
              </div>
            ) : null}
          </main>
          {slides.length > 1 ? (
            <SlidePager look="phone" at={at} count={slides.length} onChoose={choose} onKeyDown={step} />
          ) : (
            <span className="h-3" />
          )}
          {sideways ? (
            <p
              data-turn-sideways
              className="flex items-center justify-center gap-1.5 pb-3 text-sm text-muted-foreground"
            >
              <RotateCwSquare aria-hidden="true" className="size-4 shrink-0" />
              {deckViewCopy.turnSideways}
            </p>
          ) : null}
        </div>
        {shown === undefined ? null : (
          <PhonePhoto client={client} view={view} slide={shown} photo={photo} assets={assets} />
        )}
        <div className="flex min-h-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)]" data-phone-aira>
          <div className="mx-auto flex min-h-0 w-full max-w-150 flex-1 flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
            <AiraDeckPanel
              deck={client}
              editingRuns={editingRuns}
              assetUrl={thumbAt(0, size)}
              Slide={ChatSlide}
              target={target}
              hasSlides={slides.length > 0}
              welcome="docked"
              onWorking={setWorking}
              slides={slides}
              onSlide={(slide) => {
                setGrid(false)
                onChoose(slide)
              }}
            />
          </div>
        </div>
        {stuck ? <PhoneNewer client={client} /> : null}
        {grid ? (
          <PhoneSlideGrid
            view={view}
            slides={slides}
            at={at}
            thumbAt={thumbAt}
            onChoose={(index) => {
              setGrid(false)
              choose(index)
            }}
          />
        ) : null}
      </div>
    </OpenProduct>
  )
}

function OpenDeck({
  id,
  open,
  failed,
  remote,
  chosen,
  onChoose,
  onRetry,
  onSignIn,
  retried,
}: {
  readonly id: string
  readonly open: Opens<DoomDeck>
  readonly failed: { readonly title: string; readonly body: string; readonly again: boolean }
  readonly remote: DoomRemote
  readonly chosen: string | null
  readonly onChoose: (slide: doom.NodeId) => void
  readonly onRetry: () => void
  readonly onSignIn: () => void
  readonly retried: boolean
}) {
  const opening = useViewDeck(id, remote, open, undefined, reloadNewer)
  const unavailable = opening.status === "unavailable" || opening.status === "newer"
  const retry = useRef<HTMLButtonElement>(null)
  const missing = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (unavailable && retried) retry.current?.focus({ preventScroll: true })
    if (opening.status === "missing" && retried) missing.current?.focus({ preventScroll: true })
  }, [opening.status, unavailable, retried])
  if (opening.status === "ready") {
    const product = doom.deckProduct(opening.deck.view())
    const shown = { client: opening.deck, chosen, onChoose }
    if (product !== "motion") return <AiraLayout {...shown} product={product} focusOnOpen={retried} />
    return <FilmLayout {...shown} />
  }
  if (opening.status === "signed-out") return <GuestPage id={id} onFailed={onSignIn} />
  if (opening.status === "loading")
    return (
      <>
        <PhoneHeader back={deckViewCopy.back} />
        <main role="status" aria-busy="true" className="flex min-h-0 flex-1 flex-col">
          <span className="sr-only">{deckViewCopy.opening}</span>
          <Skeleton className="flex-1" />
        </main>
      </>
    )
  return (
    <>
      <PhoneHeader back={deckViewCopy.back} />
      <main className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        <h1 ref={missing} tabIndex={-1} className="text-[length:var(--type-title)] font-semibold">
          {unavailable ? failed.title : productCopy.deckNotFoundTitle}
        </h1>
        <p className="max-w-70 text-sm text-muted-foreground">
          {unavailable ? failed.body : productCopy.deckNotFoundBody}
        </p>
        {unavailable && failed.again && (
          <Button ref={retry} type="button" className="mt-3 h-11" onClick={onRetry}>
            {productCopy.payTryAgain}
          </Button>
        )}
      </main>
    </>
  )
}

export default function MobileDeckView({
  id: asked,
  onSignIn,
  remote = sharedRemote,
  mint = crypto.randomUUID,
}: {
  readonly id: string | null
  readonly onSignIn: () => void
  readonly remote?: DoomRemote
  readonly mint?: () => string
}) {
  usePageMark("own-insets")
  const [id] = useState(() => asked ?? mint.call(crypto))
  const [chosen, setChosen] = useState(() => slideAddressRead(window.location.search))
  const [attempt, setAttempt] = useState(0)
  const [full, setFull] = useState(false)
  const [open] = useState(() => (asked === null ? making(() => setFull(true)) : openEditable))
  const failed = {
    title: asked === null ? productCopy.deckFullTitle : productCopy.deckOpenFailed,
    body: full ? productCopy.deckFullBody : productCopy.decksFailedBody,
    again: !full,
  }
  return (
    <div data-mobile-deck className="relative flex h-dvh flex-col overflow-hidden overscroll-none bg-background">
      <OpenDeck
        key={attempt}
        id={id}
        open={open}
        failed={failed}
        remote={remote}
        retried={attempt > 0}
        onSignIn={onSignIn}
        chosen={chosen}
        onRetry={() => setAttempt((current) => current + 1)}
        onChoose={(slide) => {
          window.history.replaceState(window.history.state, "", slideAddressOf(window.location, slide))
          setChosen(slide)
        }}
      />
    </div>
  )
}
