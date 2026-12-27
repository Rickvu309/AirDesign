import { useEffect, useEffectEvent, type RefObject } from "react"
import type { Point } from "@/editing/slide-geometry"
import { boundedScale, wheelScale, type Size } from "../canvas-gestures/index"

type SafariGesture = Event & { readonly scale?: number; readonly clientX?: number; readonly clientY?: number }
type About = { readonly clientX: number; readonly clientY: number }

export function useCanvasWheel({
  stage,
  viewport,
  liveScale,
  pan,
  glideZoom,
  glidePan,
  settleGlide,
}: {
  readonly stage: RefObject<HTMLElement | null>
  readonly viewport: Size | null
  readonly liveScale: () => number
  readonly pan: { readonly position: () => Point; readonly moveTo: (point: Point) => void }
  readonly glideZoom: (next: number, about?: About) => void
  readonly glidePan: (delta: Point) => boolean
  readonly settleGlide: () => void
}) {
  const wheel = useEffectEvent((event: WheelEvent, pinching: boolean) => {
    if (viewport === null) return
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault()
      if (pinching) return
      glideZoom(wheelScale(liveScale(), event.deltaY, event.deltaMode), event)
      return
    }
    event.preventDefault()
    const mode = event.deltaMode
    const horizontal = event.shiftKey && event.deltaX === 0
    const dx = horizontal ? event.deltaY : event.deltaX
    const dy = horizontal ? 0 : event.deltaY
    const line = 40
    const deltaX =
      -dx * (mode === WheelEvent.DOM_DELTA_PAGE ? viewport.w : mode === WheelEvent.DOM_DELTA_LINE ? line : 1)
    const deltaY =
      -dy * (mode === WheelEvent.DOM_DELTA_PAGE ? viewport.h : mode === WheelEvent.DOM_DELTA_LINE ? line : 1)
    if (glidePan({ x: deltaX, y: deltaY })) return
    const { x, y } = pan.position()
    pan.moveTo({ x: x + deltaX, y: y + deltaY })
  })
  const gestureZoom = useEffectEvent((factor: number, about: About | undefined) => {
    if (viewport === null) return
    glideZoom(boundedScale(liveScale() * factor), about)
  })
  const gestureEnd = useEffectEvent(() => {
    if (viewport === null) return
    settleGlide()
  })
  const wheeling = viewport !== null
  useEffect(() => {
    const element = stage.current
    if (!wheeling || element === null) return
    let pinching: number | null = null
    let pointer: About | null = null
    const onPointerMove = (event: PointerEvent) => {
      pointer = { clientX: event.clientX, clientY: event.clientY }
    }
    const onWheel = (event: WheelEvent) => wheel(event, pinching !== null)
    const onGestureStart = (raw: Event) => {
      raw.preventDefault()
      pinching = (raw as SafariGesture).scale ?? 1
    }
    const onGestureChange = (raw: Event) => {
      const event = raw as SafariGesture
      event.preventDefault()
      const next = event.scale
      if (pinching === null || next === undefined || !Number.isFinite(next) || next <= 0) return
      const factor = next / pinching
      pinching = next
      const at =
        event.clientX !== undefined && event.clientY !== undefined && (event.clientX !== 0 || event.clientY !== 0)
          ? { clientX: event.clientX, clientY: event.clientY }
          : (pointer ?? undefined)
      gestureZoom(factor, at)
    }
    const onGestureEnd = (raw: Event) => {
      raw.preventDefault()
      pinching = null
      gestureEnd()
    }
    element.addEventListener("pointermove", onPointerMove, { passive: true })
    element.addEventListener("wheel", onWheel, { passive: false })
    element.addEventListener("gesturestart", onGestureStart, { passive: false })
    element.addEventListener("gesturechange", onGestureChange, { passive: false })
    element.addEventListener("gestureend", onGestureEnd, { passive: false })
    return () => {
      element.removeEventListener("pointermove", onPointerMove)
      element.removeEventListener("wheel", onWheel)
      element.removeEventListener("gesturestart", onGestureStart)
      element.removeEventListener("gesturechange", onGestureChange)
      element.removeEventListener("gestureend", onGestureEnd)
    }
  }, [stage, wheeling])
}
