import { useRef, type PointerEvent, type RefObject } from "react"
import type { Point } from "@/editing/slide-geometry"
import { boundedScale } from "./canvas-gestures/canvas-view"

export type Touches = readonly [Point, Point]

export type PinchStart = { readonly touches: Touches; readonly scale: number; readonly point: Point }

type About = { readonly clientX: number; readonly clientY: number }

export function middleOf([one, two]: Touches): Point {
  return { x: (one.x + two.x) / 2, y: (one.y + two.y) / 2 }
}

export function spreadOf([one, two]: Touches): number {
  return Math.hypot(two.x - one.x, two.y - one.y)
}

export function pinchedScale(start: PinchStart, now: Touches): number {
  return boundedScale((start.scale * spreadOf(now)) / Math.max(1, spreadOf(start.touches)))
}

export function useCanvasPinch({
  slideBox,
  scale,
  zoomTo,
  onStart,
}: {
  readonly slideBox: RefObject<HTMLElement | null>
  readonly scale: number
  readonly zoomTo: (scale: number, about: About, point: Point) => void
  readonly onStart: () => void
}) {
  const touches = useRef(new Map<number, Point>())
  const pinching = useRef(new Set<number>())
  const start = useRef<PinchStart | null>(null)
  const pair = (): Touches | null => {
    const [one, two] = touches.current.values()
    return one === undefined || two === undefined ? null : [one, two]
  }
  return {
    down(event: PointerEvent<HTMLElement>): boolean {
      if (event.pointerType !== "touch") return false
      if (event.isPrimary) {
        touches.current.clear()
        pinching.current.clear()
      }
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const now = pair()
      if (now === null) return false
      onStart()
      for (const id of touches.current.keys()) pinching.current.add(id)
      const middle = middleOf(now)
      const box = slideBox.current?.getBoundingClientRect()
      const point = box === undefined ? middle : { x: (middle.x - box.left) / scale, y: (middle.y - box.top) / scale }
      start.current = { touches: now, scale, point }
      return true
    },
    move(event: PointerEvent<HTMLElement>): boolean {
      if (event.pointerType !== "touch") return false
      if (touches.current.has(event.pointerId))
        touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (!pinching.current.has(event.pointerId)) return false
      const now = pair()
      const begun = start.current
      if (now !== null && begun !== null) {
        const middle = middleOf(now)
        zoomTo(pinchedScale(begun, now), { clientX: middle.x, clientY: middle.y }, begun.point)
      }
      return true
    },
    up(event: PointerEvent<HTMLElement>): boolean {
      touches.current.delete(event.pointerId)
      if (pair() === null) start.current = null
      return pinching.current.delete(event.pointerId)
    },
  }
}
