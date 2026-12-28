import type * as doom from "@airdesign/doom"
import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react"
import type { CanvasGesture } from "./canvas-gesture"
import { unitOf } from "../deck-session/index"
import type { Placed, SlideGeometry } from "@/editing/slide-geometry"
import type { PointerArgs } from "./use-canvas-pointer"

type HoverPoint = Pick<ReactPointerEvent, "clientX" | "clientY" | "metaKey" | "ctrlKey">

export function useCanvasHover({
  latest,
  active,
  panning,
  chainAt,
}: {
  readonly latest: RefObject<PointerArgs>
  readonly active: RefObject<CanvasGesture | null>
  readonly panning: boolean
  readonly chainAt: (point: HoverPoint, geometry: SlideGeometry, view: doom.Doom) => readonly Placed[] | null
}) {
  const point = useRef<HoverPoint | null>(null)
  const queued = useRef<HoverPoint | null>(null)
  const frame = useRef(0)

  function cancel() {
    queued.current = null
    if (frame.current !== 0) {
      cancelAnimationFrame(frame.current)
      frame.current = 0
    }
  }

  function update(at: HoverPoint) {
    const a = latest.current
    const chain = chainAt(at, a.geometry, a.view)
    a.setHover(
      chain === null ? null : unitOf(chain, a.selection.inside, a.deep === true || at.metaKey || at.ctrlKey).id,
    )
  }

  function schedule(at: HoverPoint) {
    queued.current = at
    if (frame.current !== 0) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      const next = queued.current
      queued.current = null
      if (next === null) return
      const a = latest.current
      if (active.current !== null || a.panning || a.texting) return
      update(next)
    })
  }

  function clear() {
    cancel()
    point.current = null
    latest.current.setHover(null)
  }

  function restore() {
    const a = latest.current
    const at = point.current
    if (at === null || a.texting || active.current !== null) return
    const under =
      typeof document.elementFromPoint === "function"
        ? document.elementFromPoint(at.clientX, at.clientY)
        : a.stage.current
    if (a.stage.current?.contains(under)) update(at)
  }

  useEffect(() => {
    if (panning) {
      cancel()
      latest.current.setHover(null)
    } else {
      restore()
    }
  }, [panning])

  useEffect(() => cancel, [])

  return { point, update, schedule, cancel, clear, restore }
}
