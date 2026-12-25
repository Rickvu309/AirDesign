import { type KeyboardEvent, type PointerEvent, useRef } from "react"
import { composing } from "@/lib/composing"
import { arrowOf } from "@/lib/gestures"

type Dragged = {
  readonly label: string
  readonly said: string
  readonly value: number
  readonly limits: { readonly min: number; readonly max: number }
  readonly pixels: number
  readonly bounded: (value: number) => number
  readonly onDraft: (value: number | null) => void
  readonly onDone: (value: number) => void
}

type Held = { readonly x: number; readonly from: number; readonly pixels: number; to: number }

export function useDragValue({ label, said, value, limits, pixels, bounded, onDraft, onDone }: Dragged) {
  const held = useRef<Held | null>(null)
  const drop = () => {
    if (held.current === null) return
    held.current = null
    onDraft(null)
  }
  const land = () => {
    const last = held.current
    drop()
    if (last !== null && last.to !== last.from) onDone(last.to)
  }
  const move = (now: Held, to: number) => {
    if (to === now.to) return
    now.to = to
    onDraft(to)
  }
  return {
    role: "slider",
    tabIndex: 0,
    "aria-label": label,
    "aria-valuenow": value,
    "aria-valuemin": limits.min,
    "aria-valuemax": limits.max,
    "aria-valuetext": said,
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return
      event.stopPropagation()
      event.currentTarget.setPointerCapture(event.pointerId)
      land()
      held.current = { x: event.clientX, from: value, pixels, to: value }
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const now = held.current
      if (now === null || !event.currentTarget.hasPointerCapture(event.pointerId)) return
      move(now, bounded(now.from + Math.round((event.clientX - now.x) / now.pixels)))
    },
    onPointerUp: land,
    onPointerCancel: drop,
    onLostPointerCapture: drop,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (composing(event)) return
      if (event.key === "Escape") drop()
      const step = arrowOf(event.key)
      if (step === null || event.altKey || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      event.stopPropagation()
      held.current ??= { x: 0, from: value, pixels, to: value }
      move(held.current, bounded(held.current.to + (step.x - step.y) * (event.shiftKey ? 10 : 1)))
    },
    onKeyUp: (event: KeyboardEvent<HTMLElement>) => {
      if (!event.currentTarget.matches(":active") && (arrowOf(event.key) !== null || event.key === "Meta")) land()
    },
    onBlur: land,
  } as const
}
