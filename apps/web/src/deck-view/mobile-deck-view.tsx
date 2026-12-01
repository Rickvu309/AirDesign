import * as doom from "@airdesign/doom"
import { httpDoomRemote, type DoomDeck } from "@airdesign/live"
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from "react"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { Skeleton } from "@/components/ui/skeleton"
import { deckViewCopy } from "@/copy/deck-view-copy"
import { productCopy } from "@/copy/product-copy"
import { slideListCopy } from "@/copy/slide-list-copy"
import { useAssetUrls } from "@/editing/use-asset-urls"
import { cn } from "@/lib/class-names"
import { composing } from "@/lib/composing"
import { slideAddressOf, slideAddressRead } from "@/lib/slide-address"
import { slideNumber } from "@/lib/slide-numbering"
import { useViewDeck } from "./use-view-deck"
import { fitWidth, stepOf, useRoom, ViewSlide } from "./view-slide"

const remote = httpDoomRemote()
const space = "px-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
const navigationButton =
  "size-12 touch-manipulation rounded-full [-webkit-tap-highlight-color:transparent] active:bg-line aria-disabled:opacity-40"

function deckListAddress() {
  if (!URL.canParse(document.referrer)) return "/"
  const from = new URL(document.referrer)
  return from.origin === window.location.origin && (from.pathname === "/" || from.pathname === "/all")
    ? `${from.pathname}${from.search}`
    : "/"
}

function Reading({
  client,
  focusOnOpen,
  chosen,
  onChoose,
}: {
  readonly client: Pick<DoomDeck, "deck" | "view" | "subscribe">
  readonly focusOnOpen: boolean
  readonly chosen: string | null
  readonly onChoose: (slide: doom.NodeId) => void
}) {
  const view = useSyncExternalStore(client.subscribe, client.view)
  const { assetUrl } = useAssetUrls(client.deck, view)
  const slides = doom.slidesOf(view)
  const [stage, room] = useRoom("mobile")
  useEffect(() => {
    if (focusOnOpen) stage.current?.focus({ preventScroll: true })
  }, [focusOnOpen, stage])
  const start = useRef<{ readonly pointer: number; readonly x: number; readonly y: number } | null>(null)
  const at = Math.max(
    0,
    slides.findIndex((slide) => slide.id === chosen),
  )
  const shown = slides[at]
  const width = room === null ? 0 : fitWidth(room, doom.deckOf(view).size, { x: 16, top: 12, bottom: 12 })
  const name = doom.deckName(view)

  function choose(index: number) {
    const next = slides[index]
    if (next !== undefined && index !== at) onChoose(next.id)
  }

  function startSwipe(event: PointerEvent) {
    if (event.pointerType !== "touch") return
    start.current = event.isPrimary ? { pointer: event.pointerId, x: event.clientX, y: event.clientY } : null
  }

  function endSwipe(event: PointerEvent) {
    const from = start.current
    start.current = null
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
    <>
      <h1 className="absolute right-[calc(max(1rem,env(safe-area-inset-right))+3rem)] left-[calc(max(1rem,env(safe-area-inset-left))+3rem)] top-[max(0.5rem,env(safe-area-inset-top))] grid h-12 place-items-center">
        <span className="w-full truncate text-center text-base font-semibold" title={name}>
          {name}
        </span>
      </h1>
      <main
        ref={stage}
        className="mr-[env(safe-area-inset-right)] ml-[env(safe-area-inset-left)] flex min-h-0 min-w-0 flex-1 items-center justify-center [touch-action:pan-y_pinch-zoom]"
        style={slides.length > 1 ? undefined : { marginBottom: "env(safe-area-inset-bottom)" }}
        tabIndex={0}
        aria-label={deckViewCopy.slide}
        aria-keyshortcuts={slides.length > 1 ? deckViewCopy.keys.slide : undefined}
        onKeyDown={step}
        onPointerDown={startSwipe}
        onPointerUp={endSwipe}
        onPointerCancel={() => {
          start.current = null
        }}
      >
        {shown === undefined ? (
          <p className="text-sm text-muted-foreground">{deckViewCopy.noDeck}</p>
        ) : width > 0 ? (
          <ViewSlide
            view={view}
            slide={shown.id}
            width={width}
            assetUrl={assetUrl}
            picked={[]}
            onPick={undefined}
            className="rounded-xs shadow-[0_0_0_1px_var(--black-10),0_3px_8px_var(--black-5)]"
          />
        ) : null}
      </main>
      {slides.length > 1 && (
        <footer
          role="group"
          aria-label={slideListCopy.listName}
          onKeyDown={step}
          className={cn(
            "flex shrink-0 items-center justify-center gap-4 border-t border-line bg-background pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]",
            space,
          )}
        >
          <Button
            variant="ghost"
            size="icon"
            className={navigationButton}
            aria-label={deckViewCopy.previousSlide}
            aria-keyshortcuts={deckViewCopy.keys.previous}
            disabled={at === 0}
            focusableWhenDisabled
            onClick={() => choose(at - 1)}
          >
            <EditorIcon name="chevl" size={22} />
          </Button>
          <span role="status" className="min-w-12 text-center text-sm text-muted-foreground tabular-nums">
            <span aria-hidden="true">{deckViewCopy.counter(slideNumber(at), slides.length)}</span>
            <span className="sr-only">{slideListCopy.slideName(slideNumber(at), slides.length)}</span>
          </span>
          <Button
            variant="ghost"
            size="icon"
            className={navigationButton}
            aria-label={deckViewCopy.nextSlide}
            aria-keyshortcuts={deckViewCopy.keys.next}
            disabled={at === slides.length - 1}
            focusableWhenDisabled
            onClick={() => choose(at + 1)}
          >
            <EditorIcon name="chevr" size={22} />
          </Button>
        </footer>
      )}
    </>
  )
}

function OpenDeck({
  id,
  chosen,
  onChoose,
  onRetry,
  onSignIn,
  retried,
}: {
  readonly id: string
  readonly chosen: string | null
  readonly onChoose: (slide: doom.NodeId) => void
  readonly onRetry: () => void
  readonly onSignIn: () => void
  readonly retried: boolean
}) {
  const opening = useViewDeck(id, remote, { recover: true })
  const retry = useRef<HTMLButtonElement>(null)
  const missing = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (opening.status === "signed-out") onSignIn()
    if (opening.status === "unavailable" && retried) retry.current?.focus({ preventScroll: true })
    if (opening.status === "missing" && retried) missing.current?.focus({ preventScroll: true })
  }, [opening.status, retried, onSignIn])
  if (opening.status === "ready")
    return <Reading client={opening.deck} focusOnOpen={retried} chosen={chosen} onChoose={onChoose} />
  if (opening.status === "loading" || opening.status === "signed-out")
    return (
      <main role="status" aria-busy="true" className="flex min-h-0 flex-1 items-center justify-center p-4">
        <span className="sr-only">{deckViewCopy.opening}</span>
        <Skeleton className="aspect-video w-[min(100%,calc((100dvh-6rem)*16/9))]" />
      </main>
    )
  const unavailable = opening.status === "unavailable"
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
      <h1 ref={missing} tabIndex={-1} className="text-[length:var(--type-title)] font-semibold">
        {unavailable ? productCopy.deckOpenFailed : productCopy.deckNotFoundTitle}
      </h1>
      <p className="max-w-70 text-sm text-muted-foreground">
        {unavailable ? productCopy.decksFailedBody : productCopy.deckNotFoundBody}
      </p>
      {unavailable && (
        <Button ref={retry} type="button" className="mt-3 h-11" onClick={onRetry}>
          {productCopy.payTryAgain}
        </Button>
      )}
    </main>
  )
}

export default function MobileDeckView({ id, onSignIn }: { readonly id: string; readonly onSignIn: () => void }) {
  const [chosen, setChosen] = useState(() => slideAddressRead(window.location.search))
  const [attempt, setAttempt] = useState(0)
  return (
    <div data-mobile-deck className="relative flex h-dvh flex-col overflow-hidden overscroll-none bg-canvas">
      <header
        className={cn(
          "flex shrink-0 items-center border-b border-line bg-background pt-[max(0.5rem,env(safe-area-inset-top))] pb-2",
          space,
        )}
      >
        <a
          href={deckListAddress()}
          aria-label={deckViewCopy.back}
          className="relative z-10 -ml-2 flex size-12 touch-manipulation items-center justify-center rounded-full text-foreground select-none [-webkit-tap-highlight-color:transparent] active:bg-line"
        >
          <EditorIcon name="chevl" size={22} />
        </a>
      </header>
      <OpenDeck
        key={attempt}
        id={id}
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
