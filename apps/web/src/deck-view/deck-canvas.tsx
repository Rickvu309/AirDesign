import type * as doom from "@airdesign/doom"
import { DoomSlide } from "@airdesign/render"
import { memo, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react"
import { Button } from "@/components/ui/button"
import { deckViewCopy } from "@/copy/deck-view-copy"
import { slideViewCopy } from "@/copy/slide-view-copy"
import {
  cardBox,
  fittedGrid,
  gridPaintMargin,
  gridShown,
  keptGridShows,
  pannedGrid,
  revealedGrid,
  wheeledGrid,
  zoomedGridBy,
  type GridCamera,
  type GridView,
} from "@/editing/grid-camera"
import type { GridCard, GridLayout, GridSize } from "@/editing/grid-layout"
import { reducedMotion } from "@/editing/trace-spark"
import { slideNumber } from "@/lib/slide-numbering"

import { useGridArrival } from "./use-grid-arrival"
import { useOpenProduct } from "@/lib/open-product"

export type DeckCanvasHandle = {
  readonly zoomBy: (factor: number) => void
  readonly fit: () => void
}

type Point = { readonly x: number; readonly y: number }

type Pair = { readonly mid: Point; readonly distance: number }

type Hold =
  | { readonly kind: "idle" }
  | { readonly kind: "press" | "pan"; readonly pointer: number; readonly from: Point; readonly view: GridView }
  | { readonly kind: "pinch"; readonly from: Pair; readonly view: GridView }

type SafariGesture = Event & { readonly scale?: number }

const islandClear = { fit: 24, reveal: 52 } as const

const dragThreshold = 4

const glideTime = 260

const restAfter = 160

const numbered = { width: 88, above: 22 } as const

function viewOf(camera: GridCamera, layout: GridLayout, room: GridSize): GridView {
  if (camera !== "fit") return camera
  const fit = fittedGrid(layout, { width: room.width, height: Math.max(0, room.height - islandClear.fit) })
  return { ...fit, y: fit.y + islandClear.fit }
}

function rowGap(layout: GridLayout): number {
  return layout.cards.reduce((gap, card, index) => {
    const before = layout.cards[index - 1]
    return before === undefined || before.top === card.top ? gap : Math.min(gap, card.top - before.top - before.height)
  }, Number.POSITIVE_INFINITY)
}

function glided(from: GridView, to: GridView, centre: Point, progress: number): GridView {
  const eased = 1 - (1 - progress) ** 5
  const scale = from.scale * (to.scale / from.scale) ** eased
  const start = { x: (centre.x - from.x) / from.scale, y: (centre.y - from.y) / from.scale }
  const end = { x: (centre.x - to.x) / to.scale, y: (centre.y - to.y) / to.scale }
  const at = { x: start.x + (end.x - start.x) * eased, y: start.y + (end.y - start.y) * eased }
  return { x: centre.x - at.x * scale, y: centre.y - at.y * scale, scale }
}

const Card = memo(function Card({
  card,
  count,
  view,
  painted,
  current,
  assetUrl,
}: {
  readonly card: GridCard
  readonly count: number
  readonly view: doom.Doom
  readonly painted: boolean
  readonly current: boolean
  readonly assetUrl: (name: string) => string | undefined
}) {
  const product = useOpenProduct()
  const number = slideNumber(card.index)
  return (
    <div
      className="deck-view-card"
      style={{ left: card.left, top: card.top, width: card.width, height: card.height }}
      data-current={current ? "" : undefined}
    >
      <Button
        variant="slide-card"
        size="bare"
        className="absolute inset-0 block"
        aria-current={current ? "true" : undefined}
        tabIndex={current ? 0 : -1}
        aria-label={slideViewCopy[product].slideName(number, count)}
        aria-keyshortcuts={deckViewCopy.keys.open}
        data-view-tile={card.id}
        data-index={card.index}
      />
      <div aria-hidden="true" className="deck-view-lift pointer-events-none" data-slide-card>
        <div className="deck-view-clip" data-view-paint={card.id}>
          {painted ? <DoomSlide doom={view} slide={card.id} width={card.width} assetUrl={assetUrl} /> : null}
          <span key={`${String(card.width)}:${String(card.height)}`} className="absolute inset-0" data-view-arrival />
        </div>
        <span className="deck-view-frame" data-grid-overlay />
      </div>
      <span aria-hidden="true" className="deck-view-label" data-grid-overlay>
        <span className="deck-view-number">{number}</span>
      </span>
    </div>
  )
})

export function DeckCanvas({
  handle,
  caught,
  view,
  layout,
  current,
  active,
  assetUrl,
  onScale,
  onOpen,
}: {
  readonly handle: Ref<DeckCanvasHandle>
  readonly caught: () => doom.Rev
  readonly view: doom.Doom
  readonly layout: GridLayout
  readonly current: number
  readonly active: boolean
  readonly assetUrl: (name: string) => string | undefined
  readonly onScale: (percent: number) => void
  readonly onOpen: (index: number, from: Element | null) => void
}) {
  const product = useOpenProduct()
  const board = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const camera = useRef<GridCamera>("fit")
  const latest = useRef({ layout, current, onScale, room: { width: 0, height: 0 }, origin: { x: 0, y: 0 } })
  const timers = useRef<{ glide?: number | undefined; rest?: ReturnType<typeof setTimeout> }>({})
  const [painted, setPainted] = useState<ReadonlySet<doom.NodeId>>(new Set())
  const paintedNow = useRef(painted)
  const percent = useRef<number | null>(null)

  function paint(also: readonly number[] = []) {
    const { layout: laid, room, onScale: tell } = latest.current
    const shown = viewOf(camera.current, laid, room)
    const sheet = world.current
    if (sheet !== null) {
      sheet.style.transform = `translate(${String(shown.x)}px, ${String(shown.y)}px) scale(${String(shown.scale)})`
      for (const overlay of sheet.querySelectorAll<HTMLElement>("[data-grid-overlay]"))
        overlay.style.setProperty("--grid-scale", String(shown.scale))
      sheet.toggleAttribute(
        "data-numbered",
        (laid.cards[0]?.width ?? 0) * shown.scale >= numbered.width && rowGap(laid) * shown.scale >= numbered.above,
      )
    }
    const rounded = Math.round(shown.scale * 100)
    if (rounded !== percent.current) {
      percent.current = rounded
      tell(rounded)
    }
    if (room.width === 0 || room.height === 0) return
    const near = [...gridShown(laid, shown, room, gridPaintMargin), ...also].flatMap(
      (index) => laid.cards[index]?.id ?? [],
    )
    if (near.every((id) => paintedNow.current.has(id))) return
    paintedNow.current = new Set([...paintedNow.current, ...near])
    setPainted(paintedNow.current)
  }

  function rest() {
    clearTimeout(timers.current.rest)
    const { layout: laid, room } = latest.current
    world.current?.style.setProperty("--grid-scale", String(viewOf(camera.current, laid, room).scale))
  }

  function settle(): GridView {
    if (timers.current.glide !== undefined) cancelAnimationFrame(timers.current.glide)
    timers.current.glide = undefined
    const { layout: laid, room } = latest.current
    return viewOf(camera.current, laid, room)
  }

  function jump(next: GridCamera) {
    settle()
    camera.current = next
    paint()
    rest()
  }

  function move(step: (now: GridView) => GridCamera) {
    camera.current = step(settle())
    paint()
    clearTimeout(timers.current.rest)
    timers.current.rest = setTimeout(rest, restAfter)
  }

  function glide(step: (now: GridView) => GridCamera) {
    const now = settle()
    const target = step(now)
    if (reducedMotion().matches) {
      jump(target)
      return
    }
    const { layout: laid, room } = latest.current
    const to = viewOf(target, laid, room)
    const begun = performance.now()
    const middle = centre()
    paint(gridShown(laid, to, room, gridPaintMargin))
    const frame = (time: number) => {
      const progress = Math.min(1, Math.max(0, (time - begun) / glideTime))
      camera.current = progress === 1 ? target : glided(now, to, middle, progress)
      paint()
      if (progress < 1) timers.current.glide = requestAnimationFrame(frame)
      else {
        timers.current.glide = undefined
        rest()
      }
    }
    timers.current.glide = requestAnimationFrame(frame)
  }

  function reveal(index: number) {
    const { layout: laid, room } = latest.current
    const now = settle()
    const box = cardBox(laid, now, index)
    if (box === null || room.width === 0 || room.height === 0) return
    const top = islandClear.reveal
    const next = revealedGrid(now, box, { left: 0, top, width: room.width, height: Math.max(0, room.height - top) })
    if (next !== now) jump(next)
  }

  function centre(): Point {
    const { room } = latest.current
    return { x: room.width / 2, y: (room.height + islandClear.fit) / 2 }
  }

  useImperativeHandle(handle, () => ({
    zoomBy: (factor) => glide((now) => zoomedGridBy(now, factor, centre())),
    fit: () => glide(() => "fit"),
  }))

  useLayoutEffect(() => {
    const element = board.current
    if (element === null) return
    const measure = () => {
      const box = element.getBoundingClientRect()
      const room = { width: element.clientWidth, height: element.clientHeight }
      const held = latest.current
      latest.current = { ...held, room, origin: { x: box.left, y: box.top } }
      if (held.room.width === room.width && held.room.height === room.height) return
      jump(keptGridShows(camera.current, held.layout, room, held.current))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    latest.current = { ...latest.current, layout, current, onScale }
    paint()
    if (timers.current.glide === undefined) rest()
  })

  useLayoutEffect(() => {
    const { room, current: focus } = latest.current
    const kept = keptGridShows(camera.current, layout, room, focus)
    if (kept !== camera.current) jump(kept)
  }, [layout])

  useLayoutEffect(() => {
    if (active) reveal(current)
  }, [current, active])

  useGridArrival(board, view, caught, active)

  useEffect(() => {
    const element = board.current
    if (element === null) return
    const points = new Map<number, Point>()
    let hold: Hold = { kind: "idle" }
    let dragged = false
    let pinching: number | null = null
    let pointer: Point | null = null
    const local = (point: Point): Point => {
      const { origin } = latest.current
      return { x: point.x - origin.x, y: point.y - origin.y }
    }
    const pair = (): Pair | null => {
      const [one, two] = [...points.values()]
      if (one === undefined || two === undefined) return null
      return {
        mid: local({ x: (one.x + two.x) / 2, y: (one.y + two.y) / 2 }),
        distance: Math.hypot(one.x - two.x, one.y - two.y),
      }
    }
    const panning = (id: number) => {
      element.setPointerCapture(id)
      element.toggleAttribute("data-panning", true)
      dragged = true
    }
    const down = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0 && event.button !== 1) return
      if (event.isPrimary) {
        points.clear()
        dragged = false
      }
      points.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const now = settle()
      const two = pair()
      if (two !== null) {
        hold = { kind: "pinch", from: two, view: now }
        for (const id of points.keys()) panning(id)
        return
      }
      const from = { x: event.clientX, y: event.clientY }
      if (event.button !== 1) {
        hold = { kind: "press", pointer: event.pointerId, from, view: now }
        return
      }
      event.preventDefault()
      hold = { kind: "pan", pointer: event.pointerId, from, view: now }
      panning(event.pointerId)
    }
    const follow = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY }
      if (!points.has(event.pointerId)) return
      const at = { x: event.clientX, y: event.clientY }
      points.set(event.pointerId, at)
      if (hold.kind === "pinch") {
        const { from, view: start } = hold
        const two = pair()
        if (two === null) return
        move(() =>
          pannedGrid(zoomedGridBy(start, two.distance / Math.max(1, from.distance), from.mid), {
            x: two.mid.x - from.mid.x,
            y: two.mid.y - from.mid.y,
          }),
        )
        return
      }
      if (hold.kind === "idle" || hold.pointer !== event.pointerId) return
      if (hold.kind === "press") {
        if (Math.hypot(at.x - hold.from.x, at.y - hold.from.y) < dragThreshold) return
        hold = { ...hold, kind: "pan" }
        panning(event.pointerId)
      }
      const { from, view: start } = hold
      move(() => pannedGrid(start, { x: at.x - from.x, y: at.y - from.y }))
    }
    const release = (event: PointerEvent) => {
      if (!points.delete(event.pointerId)) return
      const [left] = points.entries()
      if (left === undefined) {
        hold = { kind: "idle" }
        element.removeAttribute("data-panning")
        return
      }
      const [id, at] = left
      hold = { kind: "pan", pointer: id, from: at, view: settle() }
    }
    const swallow = (event: MouseEvent) => {
      if (!dragged) return
      dragged = false
      event.preventDefault()
      event.stopPropagation()
    }
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      if (pinching !== null && (event.ctrlKey || event.metaKey)) return
      move((now) => wheeledGrid(now, event, local({ x: event.clientX, y: event.clientY })))
    }
    const gestureStart = (raw: Event) => {
      raw.preventDefault()
      pinching = (raw as SafariGesture).scale ?? 1
    }
    const gestureChange = (raw: Event) => {
      raw.preventDefault()
      const scale = (raw as SafariGesture).scale
      if (pinching === null || scale === undefined || !Number.isFinite(scale) || scale <= 0) return
      const factor = scale / pinching
      pinching = scale
      move((now) => zoomedGridBy(now, factor, pointer === null ? centre() : local(pointer)))
    }
    const gestureEnd = (raw: Event) => {
      raw.preventDefault()
      pinching = null
    }
    const listeners: readonly (readonly [string, (event: never) => void, AddEventListenerOptions])[] = [
      ["pointerdown", down, {}],
      ["pointermove", follow, { passive: true }],
      ["pointerup", release, {}],
      ["pointercancel", release, {}],
      ["click", swallow, { capture: true }],
      ["wheel", wheel, { passive: false }],
      ["gesturestart", gestureStart, { passive: false }],
      ["gesturechange", gestureChange, { passive: false }],
      ["gestureend", gestureEnd, { passive: false }],
    ]
    for (const [type, listener, options] of listeners)
      element.addEventListener(type, listener as EventListener, options)
    const held = timers.current
    return () => {
      for (const [type, listener, options] of listeners)
        element.removeEventListener(type, listener as EventListener, options)
      if (held.glide !== undefined) cancelAnimationFrame(held.glide)
      clearTimeout(held.rest)
    }
  }, [])

  const count = layout.cards.length
  return (
    <div
      ref={board}
      className="deck-view-board"
      data-deck-canvas
      onClick={(event) => {
        const tile = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-view-tile]") : null
        if (tile !== null) onOpen(Number(tile.dataset.index), tile.nextElementSibling)
      }}
      onFocus={(event) => {
        const index = event.target instanceof HTMLElement ? Number(event.target.dataset.index) : Number.NaN
        if (Number.isInteger(index)) reveal(index)
      }}
    >
      <div
        ref={world}
        role="group"
        aria-label={slideViewCopy[product].listName}
        className="deck-view-world"
        data-deck-world
        data-slide-list
      >
        {layout.cards.map((card) => (
          <Card
            key={card.id}
            card={card}
            count={count}
            view={view}
            painted={painted.has(card.id)}
            current={card.index === current}
            assetUrl={assetUrl}
          />
        ))}
      </div>
    </div>
  )
}
