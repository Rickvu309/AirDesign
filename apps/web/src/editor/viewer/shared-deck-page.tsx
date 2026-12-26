import { productDefaults } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { type MouseEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { AirdesignMark } from "@/components/ui/airdesign-mark"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { presentCopy } from "@/copy/present-copy"
import { sharedDeckCopy, sharedFileCopy } from "@/copy/shared-deck-copy"
import { composing } from "@/lib/composing"
import { cn } from "@/lib/class-names"
import { useNextPictures } from "@/editing/next-pictures"
import type { LiveView } from "@/lib/doom-slice"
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
  const product = doom.deckProduct(view)
  const slides = doom.slidesOf(view).flatMap((slide) => (doom.propOf(slide, "skipped") === true ? [] : slide.id))
  const [at, setAt] = useState(0)
  const client = useMemo<LiveView>(() => ({ view: () => view, subscribe: () => () => undefined }), [view])
  const present = useDeckPresent(client, slides, at, setAt)
  useNextPictures(view, slides, present.show?.at ?? at, assetUrl)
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
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-4 sm:px-6">
        <a href="/" aria-label={sharedDeckCopy.home} className="rounded-md">
          <AirdesignMark size={28} />
        </a>
        {action}
      </header>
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
