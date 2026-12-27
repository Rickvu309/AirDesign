import { useEffect, useLayoutEffect, useRef, type RefObject } from "react"
import type * as doom from "@airdesign/doom"
import { canvasInset, type CanvasEdges } from "@/editing/canvas-zoom"
import type { Point } from "@/editing/slide-geometry"
import { scaleOf, unpanned, type CanvasPan, type Size, type Zoom } from "../canvas-gestures/index"
import { useLatestCallback } from "../slide-list/index"
import { anchorOffset, type ZoomAnchor } from "./canvas-anchor"
import { clearGlidePaint, paintGlide, panGlide, startGlide, stepGlide, type GlideState } from "./canvas-zoom-glide"
import { useCanvasWheel } from "./use-canvas-wheel"

const glideSettleMs = 160

export function useCanvasZoom({
  stage,
  slideBox,
  viewport,
  room,
  size,
  edges,
  zoom,
  scale,
  slide,
  pan,
  onZoom,
}: {
  readonly stage: RefObject<HTMLDivElement | null>
  readonly slideBox: RefObject<HTMLDivElement | null>
  readonly viewport: Size | null
  readonly room: Size
  readonly size: Size
  readonly edges: CanvasEdges
  readonly zoom: Zoom
  readonly scale: number
  readonly slide: doom.NodeId
  readonly pan: CanvasPan
  readonly onZoom: (next: Zoom) => void
}) {
  const anchor = useRef<ZoomAnchor | null>(null)
  const unmeasured = useRef<{
    readonly next: Zoom
    readonly about?: { readonly clientX: number; readonly clientY: number } | undefined
    readonly point?: Point | undefined
  } | null>(null)
  const glide = useRef<GlideState | null>(null)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  function cancelGlide(clear = true) {
    if (settleTimer.current !== undefined) clearTimeout(settleTimer.current)
    settleTimer.current = undefined
    glide.current = null
    if (clear) clearGlidePaint(slideBox.current)
  }

  const settleGlide = useLatestCallback(() => {
    if (settleTimer.current !== undefined) clearTimeout(settleTimer.current)
    settleTimer.current = undefined
    const active = glide.current
    if (active === null) return
    glide.current = null
    if (Math.abs(active.scale - scale) < 1e-9) {
      clearGlidePaint(slideBox.current)
      const element = stage.current
      const paper = slideBox.current
      if (element !== null && paper !== null) {
        pan.moveTo(anchorOffset(element, paper, active.anchor, scale, pan.position()))
      }
      if (zoom === "fit") onZoom(active.scale)
      return
    }
    anchor.current = active.anchor
    onZoom(active.scale)
  })

  function scheduleSettle() {
    if (settleTimer.current !== undefined) clearTimeout(settleTimer.current)
    settleTimer.current = setTimeout(() => settleGlide(), glideSettleMs)
  }

  function liveScale() {
    return glide.current?.scale ?? scale
  }

  function zoomTo(next: Zoom, about?: { readonly clientX: number; readonly clientY: number }, point?: Point) {
    cancelGlide(true)
    const element = stage.current
    const paper = slideBox.current
    if (
      element !== null &&
      viewport !== null &&
      (element.clientWidth !== viewport.w || element.clientHeight !== viewport.h)
    ) {
      unmeasured.current = { next, about, point }
      return
    }
    if (next === "fit") {
      anchor.current = null
      pan.moveTo(unpanned)
    } else if (element !== null && paper !== null) {
      const rect = element.getBoundingClientRect()
      const at =
        about !== undefined
          ? { x: about.clientX - rect.left, y: about.clientY - rect.top }
          : point !== undefined
            ? { x: canvasInset.side + room.w / 2, y: edges.head + canvasInset.gap + room.h / 2 }
            : { x: rect.width / 2, y: rect.height / 2 }
      const box = paper.getBoundingClientRect()
      const held = {
        point: point ?? { x: (rect.left + at.x - box.left) / scale, y: (rect.top + at.y - box.top) / scale },
        at,
      }
      if (scaleOf(next, room, size) === scale) pan.moveTo(anchorOffset(element, paper, held, scale, pan.position()))
      else anchor.current = held
    }
    onZoom(next)
  }

  function glideZoom(nextScale: number, about?: { readonly clientX: number; readonly clientY: number }) {
    const element = stage.current
    const paper = slideBox.current
    if (
      element === null ||
      paper === null ||
      (viewport !== null && (element.clientWidth !== viewport.w || element.clientHeight !== viewport.h))
    ) {
      zoomTo(nextScale, about)
      return
    }
    let base = glide.current
    if (base === null) {
      base = startGlide(scale, element.getBoundingClientRect(), paper.getBoundingClientRect())
    }
    const at = about ?? {
      clientX: base.stageLeft + element.clientWidth / 2,
      clientY: base.stageTop + element.clientHeight / 2,
    }
    const next = stepGlide(base, nextScale, at)
    glide.current = next
    paintGlide(paper, next)
    scheduleSettle()
  }

  function glidePan(delta: Point): boolean {
    const active = glide.current
    const paper = slideBox.current
    if (active === null || paper === null) return false
    const next = panGlide(active, delta)
    glide.current = next
    paintGlide(paper, next)
    scheduleSettle()
    return true
  }

  useLayoutEffect(() => {
    const asked = unmeasured.current
    unmeasured.current = null
    if (asked !== null) zoomTo(asked.next, asked.about, asked.point)
  }, [viewport?.w, viewport?.h])

  useLayoutEffect(() => {
    if (settleTimer.current !== undefined) clearTimeout(settleTimer.current)
    settleTimer.current = undefined
    glide.current = null
    const held = anchor.current
    const element = stage.current
    const paper = slideBox.current
    clearGlidePaint(paper)
    anchor.current = null
    if (held === null || element === null || paper === null) return
    pan.moveTo(anchorOffset(element, paper, held, scale, pan.position()))
  }, [scale])

  useEffect(() => () => cancelGlide(true), [slide])

  useCanvasWheel({ stage, viewport, liveScale, pan, glideZoom, glidePan, settleGlide })

  return {
    zoomTo,
    liveScale,
    flushGlide: () => {
      if (glide.current !== null) settleGlide()
    },
  }
}
