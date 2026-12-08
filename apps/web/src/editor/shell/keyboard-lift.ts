import { useEffect, useLayoutEffect, useRef, type RefObject } from "react"
import type { Point } from "@/editing/slide-geometry"

type Span = { readonly top: number; readonly bottom: number }

const breathing = 16

export function keyboardLift(box: Span, seen: Span): number {
  const top = seen.top + breathing
  const bottom = seen.bottom - breathing
  if (box.top < top) return box.top - top
  if (box.bottom <= bottom) return 0
  return Math.min(box.bottom - bottom, box.top - top)
}

function seenSpan(stage: HTMLElement): Span {
  const shown = window.visualViewport
  const room = stage.getBoundingClientRect()
  if (shown === null || shown === undefined) return { top: room.top, bottom: room.bottom }
  return {
    top: Math.max(room.top, shown.offsetTop),
    bottom: Math.min(room.bottom, shown.offsetTop + shown.height),
  }
}

export function useTextAboveKeyboard({
  editing,
  stage,
  pan,
}: {
  readonly editing: string | null
  readonly stage: RefObject<HTMLElement | null>
  readonly pan: { readonly position: () => Point; readonly moveTo: (point: Point) => void }
}) {
  const latest = useRef(pan)
  useLayoutEffect(() => {
    latest.current = pan
  })
  useEffect(() => {
    if (editing === null) return
    const shown = window.visualViewport
    const keep = () => {
      const room = stage.current
      const box = room?.querySelector("[data-text-editor]")?.getBoundingClientRect()
      if (room === null || room === undefined || box === undefined) return
      const lift = keyboardLift(box, seenSpan(room))
      if (lift === 0) return
      const { x, y } = latest.current.position()
      latest.current.moveTo({ x, y: y - lift })
    }
    shown?.addEventListener("resize", keep)
    shown?.addEventListener("scroll", keep)
    return () => {
      shown?.removeEventListener("resize", keep)
      shown?.removeEventListener("scroll", keep)
    }
  }, [editing, stage])
}
