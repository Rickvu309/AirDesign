import { productDefaults } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { type MouseEvent, type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react"
import { AirdesignMark } from "@/components/ui/airdesign-mark"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { presentCopy } from "@/copy/present-copy"
import { sharedDeckCopy, sharedFileCopy } from "@/copy/shared-deck-copy"
import { composing } from "@/lib/composing"
import { cn } from "@/lib/class-names"
import { useNextPictures } from "@/editing/next-pictures"
import type { LiveView } from "@/lib/doom-slice"
import { useWidth } from "@/lib/use-width"
import { useFittingView } from "@/film-watch/fitting-shape"
import { WatchedFilm } from "@/film-watch/watched-film"
import { DeckPresentLayer, useDeckPresent } from "./deck-present"
import { followLink, linkAt } from "./present-links"
import { Thumb } from "../deck-session/index"
import { slideViewCopy } from "@/copy/slide-view-copy"

const swipe = 40

function FittedSlide({
  view,
  slide,
  assetUrl,
}: {
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly assetUrl: (asset: string) => string | undefined
}) {
  const [width, setHost] = useWidth()
  return (
    <div ref={setHost} className="size-full">
      {width > 0 ? <Thumb view={view} slide={slide} width={width} assetUrl={assetUrl} /> : null}
    </div>
  )
}

type SharedPage = {
  readonly name: string
  readonly view: doom.Doom
  readonly assetUrl: (asset: string) => string | undefined
  readonly copyUrl?: ((asset: string) => string | undefined) | undefined
  readonly line?: string | undefined
  readonly action?: ReactNode
}

function PageHead({
  action,
  over = false,
  hidden = false,
}: Pick<SharedPage, "action"> & { readonly over?: boolean; readonly hidden?: boolean }) {
  return (
    <header
      className={cn(
        "flex h-14 shrink-0 items-center justify-between gap-3",
        !over && "px-4 sm:px-6",
        over &&
          "absolute inset-x-0 top-[env(safe-area-inset-top)] z-10 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] motion-safe:transition-opacity motion-safe:duration-200",
        over && hidden && "pointer-events-none opacity-0 focus-within:pointer-events-auto focus-within:opacity-100",
      )}
    >
      <a href="/" aria-label={sharedDeckCopy.home} className={cn("rounded-md", over && "bg-white p-0.5")}>
        <AirdesignMark size={28} />
      </a>
      {action}
    </header>
  )
}

function SharedFilm({ name, view, assetUrl, line, action }: SharedPage) {
  const { shown, ratio, fills } = useFittingView(view)
  const client = useMemo<LiveView>(() => ({ view: () => shown, subscribe: () => () => undefined }), [shown])
  const [width, setHost] = useWidth()
  const [runs, setRuns] = useState(false)
  const room = fills ? `calc(100svh * ${String(ratio)})` : `max(17.5rem, calc((100svh - 12rem) * ${String(ratio)}))`
  const told = (
    <div
      className={cn(
        "flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-[length:var(--type-body)] leading-5",
        !fills && "mt-1 px-4 sm:px-0",
      )}
    >
      <h1 className="font-semibold wrap-anywhere">{name}</h1>
      {line === undefined ? null : <p className={fills ? "opacity-70" : "text-muted-foreground"}>{line}</p>}
    </div>
  )
  return (
    <main
      className={cn("relative flex min-h-dvh flex-col text-foreground", fills ? "bg-black" : "bg-canvas")}
      data-present-page="film"
    >
      <PageHead action={action} over={fills} hidden={runs} />
      <div className={cn("flex flex-1 flex-col items-center justify-center", !fills && "pb-4 sm:px-6")}>
        <div
          className={cn("w-full", fills && "flex flex-col items-center")}
          style={{ maxWidth: fills ? undefined : room }}
        >
          <div ref={setHost} className="mx-auto w-full" style={{ maxWidth: room }} />
          <WatchedFilm
            client={client}
            from={{ urlOf: assetUrl }}
            width={width}
            ratio={ratio}
            bleed
            over={fills ? told : undefined}
            onRuns={setRuns}
          />
          {fills ? null : told}
        </div>
      </div>
    </main>
  )
}

export function SharedDeckPage(page: SharedPage) {
  return doom.deckProduct(page.view) === "motion" ? <SharedFilm {...page} /> : <SharedSlides {...page} />
}

function SharedSlides({ name, view, assetUrl: wholeUrl, copyUrl, line, action }: SharedPage) {
  const product = doom.deckProduct(view)
  const slides = doom.slidesOf(view).flatMap((slide) => (doom.propOf(slide, "skipped") === true ? [] : slide.id))
  const [at, setAt] = useState(0)
  const client = useMemo<LiveView>(() => ({ view: () => view, subscribe: () => () => undefined }), [view])
  const present = useDeckPresent(client, slides, at, setAt)
  const assetUrl = useNextPictures(view, slides, present.show?.at ?? at, wholeUrl, copyUrl)
  const size = doom.deckOf(view).size
  const slideRoom = size.h >= size.w ? "max(15rem, 100svh - 17rem)" : "100svh - 17rem"
  const idle = present.show === null
  const presentable = productDefaults[product].present
  const last = slides.length - 1
  const go = (to: number) => setAt(Math.max(0, Math.min(last, to)))
  const pressed = useRef<number | null>(null)
  const swiped = useRef(false)
  const [linked, setLinked] = useState(false)
  const linkUnder = ({ clientX: x, clientY: y, currentTarget: slide }: MouseEvent) => linkAt(view, { x, y, slide })
  useLayoutEffect(() => {
    if (!idle) return
    function listen(event: KeyboardEvent) {
      if (composing(event) || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === "ArrowLeft") go(at - 1)
      else if (event.key === "ArrowRight") go(at + 1)
      else if (presentable && (event.key === "Enter" || event.key === " ")) {
        if (event.target instanceof HTMLElement && event.target.closest("button,a") !== null) return
        present.start(at)
      } else return
      event.preventDefault()
    }
    window.addEventListener("keydown", listen)
    return () => window.removeEventListener("keydown", listen)
  })
  const shown = slides[Math.min(at, last)]
  return (
    <main className="flex min-h-dvh flex-col bg-canvas text-foreground" data-present-page="stage" inert={!idle}>
      <PageHead action={action} />
      <div className="flex flex-1 flex-col items-center justify-center px-4 pt-2 pb-[calc(3.5rem+8px)] sm:px-8">
        <h1 className="max-w-full text-center text-2xl font-semibold tracking-page-title text-balance wrap-anywhere">
          {name}
        </h1>
        {line === undefined ? null : (
          <p className="mt-2 text-center text-[length:var(--type-body)] leading-5 text-balance text-muted-foreground">
            {line}
          </p>
        )}
        {shown === undefined ? (
          <p className="mt-10 text-[length:var(--type-body)] text-muted-foreground">{sharedFileCopy[product].empty}</p>
        ) : (
          <>
            <div
              className="mt-6 w-full"
              style={{ maxWidth: `min(1120px, calc((${slideRoom}) * ${String(size.w / size.h)}))` }}
            >
              <div
                aria-label={slideViewCopy[product].slideName(at + 1, slides.length)}
                role="img"
                className={cn(
                  "w-full touch-pan-y overflow-hidden rounded-xl bg-background shadow-[0_0_0_1px_var(--black-7),0_1px_2px_var(--black-3),0_12px_32px_var(--black-4)]",
                  (presentable || linked) && "cursor-pointer",
                )}
                style={{ aspectRatio: `${String(size.w)} / ${String(size.h)}` }}
                onClick={(event) => {
                  const link = presentable ? undefined : linkUnder(event)
                  if (swiped.current) swiped.current = false
                  else if (presentable) present.start(at)
                  else if (link !== undefined) followLink(link, slides, setAt)
                }}
                onPointerMove={presentable ? undefined : (event) => setLinked(linkUnder(event) !== undefined)}
                onPointerDown={(event) => {
                  pressed.current = event.clientX
                  swiped.current = false
                }}
                onPointerUp={(event) => {
                  const from = pressed.current
                  pressed.current = null
                  if (from === null || Math.abs(event.clientX - from) < swipe) return
                  swiped.current = true
                  go(at + (event.clientX < from ? 1 : -1))
                }}
              >
                <FittedSlide key={shown} view={view} slide={shown} assetUrl={assetUrl} />
              </div>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                aria-label={slideViewCopy[product].previousSlide}
                disabled={at === 0}
                onClick={() => go(at - 1)}
              >
                <EditorIcon name="chevl" size={16} />
              </Button>
              <span
                className="min-w-14 text-center text-[length:var(--type-dense)] text-muted-foreground tabular-nums"
                data-shared-position
              >
                {sharedDeckCopy.counter(at + 1, slides.length)}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                aria-label={slideViewCopy[product].nextSlide}
                disabled={at >= last}
                onClick={() => go(at + 1)}
              >
                <EditorIcon name="chevr" size={16} />
              </Button>
              {presentable ? (
                <Button
                  type="button"
                  variant="outline"
                  size="dialog"
                  className="ms-2 gap-2"
                  onClick={() => present.start(at)}
                  data-present-play
                >
                  <EditorIcon name="play" size={14} />
                  {presentCopy.present}
                </Button>
              ) : null}
            </div>
          </>
        )}
      </div>
      <DeckPresentLayer
        present={present}
        title={name}
        client={client}
        slides={slides}
        size={size}
        assetUrl={assetUrl}
      />
    </main>
  )
}
