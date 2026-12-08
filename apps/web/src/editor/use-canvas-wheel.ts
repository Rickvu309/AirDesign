import { useEffect, useEffectEvent, type RefObject } from "react"
import type { Point } from "@/editing/slide-geometry"
import { wheelScale, type Size, type Zoom } from "./canvas-gestures/canvas-view"

export function useCanvasWheel({
  stage,
  viewport,
  scale,
  pan,
  zoomTo,
}: {
  readonly stage: RefObject<HTMLElement | null>
  readonly viewport: Size | null
  readonly scale: number
  readonly pan: { readonly position: () => Point; readonly moveTo: (point: Point) => void }
  readonly zoomTo: (next: Zoom, about?: { readonly clientX: number; readonly clientY: number }) => void
}) {
  const wheel = useEffectEvent((event: WheelEvent) => {
    if (viewport === null) return
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault()
      zoomTo(wheelScale(scale, event.deltaY), event)
      return
    }
    event.preventDefault()
    const mode = event.deltaMode
    const horizontal = event.shiftKey && event.deltaX === 0
    const dx = horizontal ? event.deltaY : event.deltaX
    const dy = horizontal ? 0 : event.deltaY
    const line = 40
    const { x, y } = pan.position()
    pan.moveTo({
      x: x - dx * (mode === WheelEvent.DOM_DELTA_PAGE ? viewport.w : mode === WheelEvent.DOM_DELTA_LINE ? line : 1),
      y: y - dy * (mode === WheelEvent.DOM_DELTA_PAGE ? viewport.h : mode === WheelEvent.DOM_DELTA_LINE ? line : 1),
    })
  })
  const wheeling = viewport !== null
  useEffect(() => {
    const element = stage.current
    if (!wheeling || element === null) return
    const onWheel = (event: WheelEvent) => wheel(event)
    element.addEventListener("wheel", onWheel, { passive: false })
    return () => element.removeEventListener("wheel", onWheel)
  }, [stage, wheeling])
}
