import * as doom from "@airdesign/doom"
import { DoomSlide, Filmstrip } from "@airdesign/render"
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { deckViewCopy } from "@/copy/deck-view-copy"
import { zoomCopy } from "@/copy/product-copy"
import { slideListCopy } from "@/copy/slide-list-copy"
import { cn } from "@/lib/class-names"
import { composing } from "@/lib/composing"
import { slideNumber } from "@/lib/slide-numbering"
import { appUrl } from "./app-url"
import { OpenLink } from "./open-link"
import { fitWidth, stepOf, useRoom, ViewSlide, type Room } from "./view-slide"

type Look = "grid" | "slide"

const looks: readonly Look[] = ["grid", "slide"]

const zoomLevels = [50, 75, 100, 150, 200] as const

const tileGap = 20

const tileMinimum = 220

const previewWidth = 56

const previewGap = 6

const zoomTravel = { duration: 300, easing: "cubic-bezier(0.77, 0, 0.175, 1)" } as const

const reducedFade = { duration: 200, easing: "ease" } as const

const leaveTime = 160

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

function zoomFrom(target: Element | null | undefined, from: DOMRect | null) {
  if (!(target instanceof HTMLElement) || from === null) return
  if (reducedMotion()) {
    target.animate([{ opacity: 0 }, { opacity: 1 }], reducedFade)
    return
  }
  const to = target.getBoundingClientRect()
  const scale = to.width > 0 ? from.width / to.width : 1
  const moved = `translate(${String(from.left - to.left)}px, ${String(from.top - to.top)}px) scale(${String(scale)})`
  target.animate(
    [
      { transformOrigin: "0 0", transform: moved },
      { transformOrigin: "0 0", transform: "none" },
    ],
    zoomTravel,
  )
}

function sideOf(room: Room): number {
  return room.width < 640 ? 16 : 24
}

function tilesOf(room: Room, level: number): { readonly columns: number; readonly width: number } {
  const inner = Math.max(0, room.width - sideOf(room) * 2)
  const minimum = (tileMinimum * level) / 100
  const columns = Math.max(1, Math.floor((inner + tileGap) / (minimum + tileGap)))
  return { columns, width: Math.floor((inner - tileGap * (columns - 1)) / columns) }
}

function islandSize(island: HTMLElement, layer: HTMLElement) {
  const { width, height } = window.getComputedStyle(layer)
  const tall = Number.parseFloat(height)
  island.style.width = width
  island.style.height = height
  island.style.borderRadius = `${String(tall > 44 ? 20 : tall / 2)}px`
}

function Island({ look, children }: { readonly look: Look; readonly children: (look: Look) => ReactNode }) {
  const island = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(look)
  const [leaving, setLeaving] = useState<Look | null>(null)
  const [moved, setMoved] = useState(false)
  if (shown !== look) {
    setLeaving(shown)
    setShown(look)
    setMoved(true)
  }

  useEffect(() => {
    if (leaving === null) return
    const timer = setTimeout(() => setLeaving(null), leaveTime)
    return () => clearTimeout(timer)
  }, [leaving])

  useLayoutEffect(() => {
    const element = island.current
    const layer = element?.querySelector<HTMLElement>(`[data-island-layer="${look}"]`)
    if (element == null || layer == null) return
    if (element.style.width === "") {
      element.style.transition = "none"
      islandSize(element, layer)
      element.getBoundingClientRect()
      element.style.transition = ""
    } else islandSize(element, layer)
    const observer = new ResizeObserver(() => islandSize(element, layer))
    observer.observe(layer)
    return () => observer.disconnect()
  }, [look])

  return (
    <div ref={island} className="deck-view-island" data-deck-view-island>
      {looks.map((each) =>
        each === look || each === leaving ? (
          <div
            key={each}
            className="deck-view-island-layer"
            data-island-layer={each}
            data-first={moved ? undefined : ""}
            data-leaving={each === look ? undefined : ""}
            inert={each !== look}
            aria-hidden={each === look ? undefined : true}
          >
            {children(each)}
          </div>
        ) : null,
      )}
    </div>
  )
}

function Rule() {
  return <span aria-hidden="true" className="deck-view-island-rule" />
}

export function DeckStage({
  view,
  id,
  name,
  slides,
  at,
  choose,
  layers,
  pick,
  assetUrl,
  openLink,
  insets,
  exitFullscreen,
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
  readonly openLink: ((url: string) => void) | undefined
  readonly insets: CSSProperties | undefined
  readonly exitFullscreen: (() => void) | undefined
}) {
  const [look, setLook] = useState<Look>("grid")
  const [zoom, setZoom] = useState(2)
  const [jump, setJump] = useState(false)
  const [stage, room] = useRoom("stage")
  const tiles = useRef<HTMLOListElement>(null)
  const strip = useRef<HTMLElement>(null)
  const island = useRef<HTMLDivElement>(null)
  const zoomedFrom = useRef<DOMRect | null>(null)
  const refocus = useRef<"switch" | "stage" | null>(null)
  const stepped = useRef(false)
  const { size } = doom.deckOf(view)
  const slide = slides[at]
  const level = zoomLevels[zoom] ?? 100
  const many = slides.length > 1
  const grid = look === "grid"
  const laidOut = room !== null

  const currentTile = () => tiles.current?.querySelector('[aria-current="true"] [data-slide-card]')
  const shownSlide = () => stage.current?.querySelector("[data-view-slide]")

  const showLook = (next: Look, from: Element | null | undefined) => {
    if (next === look) return
    const focused = document.activeElement
    refocus.current = island.current?.contains(focused) ? "switch" : stage.current?.contains(focused) ? "stage" : null
    zoomedFrom.current = from?.getBoundingClientRect() ?? null
    if (layers.length > 0) pick?.([])
    setLook(next)
  }
  const glide = (index: number) => {
    setJump(false)
    choose(index)
  }
  const openSlide = (index: number, from: Element | null) => {
    glide(index)
    showLook("slide", from)
  }

  useLayoutEffect(() => {
    const from = zoomedFrom.current
    zoomedFrom.current = null
    if (look === "grid") currentTile()?.scrollIntoView({ block: "nearest", inline: "nearest" })
    zoomFrom(look === "slide" ? shownSlide() : currentTile(), from)
    const focus = refocus.current
    refocus.current = null
    if (focus === "switch")
      island.current?.querySelector<HTMLElement>(`[data-island-layer="${look}"] [aria-pressed="true"]`)?.focus()
    if (focus === "stage") stage.current?.focus({ preventScroll: true })
  }, [look])

  useLayoutEffect(() => {
    const list = grid ? tiles : strip
    const current = list.current?.querySelector<HTMLElement>('[aria-current="true"]')
    current?.scrollIntoView({ block: "nearest", inline: "nearest" })
    if (stepped.current) current?.focus()
    stepped.current = false
  }, [at, grid, laidOut])

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (composing(event) || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey)
      return
    if (event.key === "Escape") {
      event.preventDefault()
      if (event.repeat) return
      if (layers.length > 0) pick?.([])
      else if (!grid) showLook("grid", shownSlide())
      else exitFullscreen?.()
      return
    }
    const quiet = event.target === document.body || event.target === stage.current
    if (event.key === "Enter" && grid && quiet && slide !== undefined) {
      event.preventDefault()
      openSlide(at, currentTile() ?? null)
      return
    }
    if (!many) return
    const next = stepOf(event.key, at, slides.length)
    if (next === null) return
    event.preventDefault()
    if (next === at) return
    stepped.current = (grid ? tiles : strip).current?.contains(document.activeElement) ?? false
    setJump(true)
    choose(next)
  })

  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    document.addEventListener("keydown", listen)
    return () => document.removeEventListener("keydown", listen)
  }, [])

  const columns = room === null ? null : tilesOf(room, level)
  const side = room === null ? 0 : sideOf(room)
  const tileHeight = columns === null ? 0 : Math.round((columns.width * size.h) / size.w)
  const previewHeight = Math.round(((previewWidth * size.h) / size.w) * 2) / 2
  const width = room === null ? 0 : fitWidth(room, size, { x: room.width < 640 ? 24 : 40, top: 64, bottom: 28 })
  const [firstLayer] = layers
  const layerName =
    firstLayer !== undefined && layers.length === 1 ? doom.propOf(view.nodes.get(firstLayer), "name") : undefined

  const viewSwitch = (each: Look) => (
    <div role="group" aria-label={deckViewCopy.look} className="deck-view-switch" data-on={each}>
      <span aria-hidden="true" className="deck-view-switch-knob" />
      {looks.map((option) => (
        <Button
          key={option}
          variant="ghost"
          size="icon"
          className="size-7.5"
          aria-label={option === "grid" ? slideListCopy.gridView : slideListCopy.slidesView}
          title={option === "grid" ? slideListCopy.gridView : slideListCopy.slidesView}
          aria-pressed={each === option}
          onClick={() => showLook(option, option === "slide" ? currentTile() : shownSlide())}
        >
          <EditorIcon name={option} />
        </Button>
      ))}
    </div>
  )

  const zoomTool = (
    <div role="group" aria-label={zoomCopy.field} className="flex shrink-0 items-center">
      <Button
        variant="ghost"
        size="icon"
        className="size-7.5"
        aria-label={zoomCopy.zoomOut}
        title={zoomCopy.zoomOut}
        disabled={zoom === 0}
        focusableWhenDisabled
        onClick={() => setZoom(Math.max(0, zoom - 1))}
      >
        <EditorIcon name="minus" />
      </Button>
      <span className="deck-view-zoom-level" aria-live="polite">
        {deckViewCopy.zoomLevel(level)}
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="size-7.5"
        aria-label={zoomCopy.zoomIn}
        title={zoomCopy.zoomIn}
        disabled={zoom === zoomLevels.length - 1}
        focusableWhenDisabled
        onClick={() => setZoom(Math.min(zoomLevels.length - 1, zoom + 1))}
      >
        <EditorIcon name="plus" />
      </Button>
    </div>
  )

  const previews = (
    <nav
      ref={strip}
      aria-label={slideListCopy.listName}
      className="deck-view-strip"
      data-slide-list
      data-instant={jump ? "" : undefined}
    >
      <span
        aria-hidden="true"
        className="deck-view-ring"
        style={{ height: previewHeight + 4, transform: `translateX(${String(at * (previewWidth + previewGap))}px)` }}
      />
      {slides.map((each, index) => (
        <Button
          key={each}
          variant="slide-card"
          size="bare"
          aria-current={index === at ? "true" : undefined}
          tabIndex={index === at ? 0 : -1}
          aria-label={slideListCopy.slideName(slideNumber(index), slides.length)}
          onClick={() => glide(index)}
          data-view-thumb={each}
        >
          <Filmstrip
            className="block overflow-hidden bg-white"
            width={previewWidth}
            height={previewHeight}
            paint={() => <DoomSlide doom={view} slide={each} width={previewWidth} assetUrl={assetUrl} />}
          />
        </Button>
      ))}
    </nav>
  )

  const edge = (side: "previous" | "next") => {
    const to = side === "previous" ? at - 1 : at + 1
    if (to < 0 || to >= slides.length) return null
    return (
      <div className={cn("deck-view-edge", side === "previous" ? "left-3.5" : "right-3.5")}>
        <Button
          variant="ghost"
          size="icon"
          tabIndex={-1}
          className="size-full"
          aria-label={side === "previous" ? deckViewCopy.previousSlide : deckViewCopy.nextSlide}
          aria-keyshortcuts={side === "previous" ? deckViewCopy.keys.previous : deckViewCopy.keys.next}
          title={side === "previous" ? deckViewCopy.previousSlide : deckViewCopy.nextSlide}
          onClick={() => glide(to)}
        >
          <EditorIcon name={side === "previous" ? "chevl" : "chevr"} size={18} strokeWidth={2} />
        </Button>
      </div>
    )
  }

  return (
    <div
      className="deck-view deck-view-stage flex h-dvh"
      data-deck-view-ready={id}
      data-deck-view-look={look}
      style={insets}
    >
      <div className="deck-view-room relative min-w-0 flex-1">
        <main
          ref={stage}
          tabIndex={0}
          aria-label={grid ? slideListCopy.listName : deckViewCopy.slide}
          aria-keyshortcuts={many ? deckViewCopy.keys.slide : undefined}
          className="absolute inset-0 focus-visible:-outline-offset-2"
          onClick={(event: MouseEvent<HTMLElement>) => {
            if (event.target === event.currentTarget && layers.length > 0) pick?.([])
          }}
        >
          <div
            className={cn("absolute inset-0 overflow-y-auto overscroll-contain", !grid && "invisible")}
            inert={!grid}
            data-slide-list
          >
            {columns !== null && (
              <ol
                ref={tiles}
                aria-label={slideListCopy.listName}
                className="grid content-start"
                style={{
                  padding: `64px ${String(side)}px 32px`,
                  gridTemplateColumns: `repeat(${String(columns.columns)}, ${String(columns.width)}px)`,
                  gap: tileGap,
                }}
              >
                {slides.map((each, index) => (
                  <li key={each} className="flex">
                    <Button
                      variant="slide-card"
                      size="bare"
                      aria-current={index === at ? "true" : undefined}
                      tabIndex={index === at ? 0 : -1}
                      aria-label={slideListCopy.slideName(slideNumber(index), slides.length)}
                      aria-keyshortcuts={deckViewCopy.keys.open}
                      onClick={(event) => openSlide(index, event.currentTarget.querySelector("[data-slide-card]"))}
                      data-view-tile={each}
                    >
                      <Filmstrip
                        className="deck-view-paper block overflow-hidden bg-white"
                        width={columns.width}
                        height={tileHeight}
                        paint={() => <DoomSlide doom={view} slide={each} width={columns.width} assetUrl={assetUrl} />}
                      />
                      <span aria-hidden="true" className="deck-view-badge">
                        {slideNumber(index)}
                      </span>
                    </Button>
                  </li>
                ))}
              </ol>
            )}
          </div>
          {!grid && slide !== undefined && width > 0 && (
            <>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center pt-9 *:pointer-events-auto">
                <ViewSlide
                  view={view}
                  slide={slide}
                  width={width}
                  assetUrl={assetUrl}
                  picked={layers}
                  onPick={pick}
                  className="deck-view-paper"
                />
              </div>
              {edge("previous")}
              {edge("next")}
            </>
          )}
        </main>
        <Island look={look}>
          {(each) => (
            <div className="deck-view-island-row">
              <h1 className="deck-view-island-name" title={name}>
                {name}
              </h1>
              <Rule />
              {viewSwitch(each)}
              <Rule />
              {each === "grid" ? zoomTool : previews}
              <Rule />
              <OpenLink href={appUrl(`/s/${id}`)} openLink={openLink} className="size-7.5" />
            </div>
          )}
        </Island>
        <span className="sr-only" aria-live="polite">
          {slideListCopy.slideName(slideNumber(at), slides.length)}
        </span>
        <span className="sr-only" role="status">
          {layers.length === 0
            ? null
            : layerName
              ? deckViewCopy.selectedLayerNamed(layerName)
              : deckViewCopy.layersSelected(layers.length)}
        </span>
      </div>
    </div>
  )
}
