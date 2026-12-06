import * as doom from "@airdesign/doom"
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react"
import { AirdesignMark } from "@/components/ui/airdesign-mark"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { presentCopy } from "@/copy/present-copy"
import { sharedDeckCopy } from "@/copy/shared-deck-copy"
import { composing } from "@/lib/composing"
import type { LiveView } from "@/lib/doom-slice"
import { DeckPresentLayer, useDeckPresent } from "./deck-present"
import { Thumb } from "./thumb"

const swipe = 40
const site = "https://airdesign.app/"

function FittedSlide({
  view,
  slide,
  assetUrl,
}: {
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly assetUrl: (asset: string) => string | undefined
}) {
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const node = host.current
    if (node === null) return
    const measure = () => setWidth(Math.floor(node.clientWidth))
    measure()
    if (typeof ResizeObserver !== "function") return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={host} className="size-full">
      {width > 0 ? <Thumb view={view} slide={slide} width={width} assetUrl={assetUrl} /> : null}
    </div>
  )
}

export function SharedDeckPage({
  name,
  view,
  assetUrl,
  line,
  action,
}: {
  readonly name: string
  readonly view: doom.Doom
  readonly assetUrl: (asset: string) => string | undefined
  readonly line?: string | undefined
  readonly action?: ReactNode
}) {
  const slides = doom.slidesOf(view).map((slide) => slide.id)
  const [at, setAt] = useState(0)
  const client = useMemo<LiveView>(() => ({ view: () => view, subscribe: () => () => undefined }), [view])
  const present = useDeckPresent(client, slides, at, setAt)
  const size = doom.deckOf(view).size
  const idle = present.show === null
  const last = slides.length - 1
  const go = (to: number) => setAt(Math.max(0, Math.min(last, to)))
  const pressed = useRef<number | null>(null)
  const swiped = useRef(false)
  useEffect(() => {
    if (!idle) return
    function listen(event: KeyboardEvent) {
      if (composing(event) || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === "ArrowLeft") go(at - 1)
      else if (event.key === "ArrowRight") go(at + 1)
      else if (event.key === "Enter" || event.key === " ") {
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
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-4 sm:px-6">
        <a href="/" aria-label={sharedDeckCopy.home} className="rounded-md">
          <AirdesignMark size={28} />
        </a>
        {action}
      </header>
      <div className="flex flex-1 flex-col items-center justify-center px-4 pt-2 pb-2 sm:px-8">
        <h1 className="max-w-full text-center text-2xl font-semibold tracking-page-title text-balance wrap-anywhere">
          {name}
        </h1>
        {line === undefined ? null : (
          <p className="mt-2 text-center text-[length:var(--type-body)] leading-5 text-balance text-muted-foreground">
            {line}
          </p>
        )}
        {shown === undefined ? (
          <p className="mt-10 text-[length:var(--type-body)] text-muted-foreground">{presentCopy.empty}</p>
        ) : (
          <>
            <div
              className="mt-6 w-full"
              style={{ maxWidth: `min(1120px, calc((100svh - 17rem) * ${String(size.w / size.h)}))` }}
            >
              <div
                aria-label={presentCopy.position(at + 1, slides.length)}
                role="img"
                className="w-full cursor-pointer touch-pan-y overflow-hidden rounded-xl bg-background shadow-[0_0_0_1px_var(--black-7),0_1px_2px_var(--black-3),0_12px_32px_var(--black-4)]"
                style={{ aspectRatio: `${String(size.w)} / ${String(size.h)}` }}
                onClick={() => {
                  if (swiped.current) swiped.current = false
                  else present.start(at)
                }}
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
                aria-label={presentCopy.previous}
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
                aria-label={presentCopy.next}
                disabled={at >= last}
                onClick={() => go(at + 1)}
              >
                <EditorIcon name="chevr" size={16} />
              </Button>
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
            </div>
          </>
        )}
      </div>
      <footer className="flex h-14 shrink-0 items-center justify-center px-4">
        <a
          href={site}
          target="_blank"
          rel="noopener"
          className="group inline-flex h-7 items-center gap-1.5 rounded-full ps-2 pe-2.5 text-[length:var(--type-dense)] text-muted-foreground [transition:color_var(--ease-micro),background-color_var(--ease-micro),scale_var(--ease-micro)] [-webkit-tap-highlight-color:transparent] hover:bg-black/4 hover:text-foreground motion-safe:active:scale-[0.96]"
        >
          <span className="flex opacity-60 grayscale [transition:filter_var(--ease-micro),opacity_var(--ease-micro)] group-hover:opacity-100 group-hover:grayscale-0 group-focus-visible:opacity-100 group-focus-visible:grayscale-0">
            <AirdesignMark size={14} />
          </span>
          {sharedDeckCopy.madeWith}
        </a>
      </footer>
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
