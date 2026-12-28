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
  readonly onPast: (handle: HTMLElement | null) => void
  readonly onDraft: (value: number | null) => void
  readonly onDone: (value: number) => void
}

type Held = { readonly x: number; readonly from: number; readonly pixels: number; to: number }

const halfBeat = 0.5
const ends: Readonly<Record<string, number>> = { Home: -Infinity, End: Infinity }

export function useDragValue({ label, said, value, limits, pixels, bounded, onPast, onDraft, onDone }: Dragged) {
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
  const move = (now: Held, wanted: number, handle: HTMLElement) => {
    const to = bounded(wanted)
    onPast(wanted < limits.min ? handle : null)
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
      move(now, now.from + Math.round((event.clientX - now.x) / now.pixels / halfBeat) * halfBeat, event.currentTarget)
    },
    onPointerUp: land,
    onPointerCancel: drop,
    onLostPointerCapture: drop,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (composing(event)) return
      if (event.key === "Escape") drop()
      const [step, end] = [arrowOf(event.key), ends[event.key]]
      if ((step ?? end) == null || event.altKey || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      event.stopPropagation()
      held.current ??= { x: 0, from: value, pixels, to: value }
      const by = step === null ? 0 : (step.x - step.y) * (event.shiftKey ? 10 : 1)
      move(held.current, end ?? held.current.to + by, event.currentTarget)
    },
    onKeyUp: (event: KeyboardEvent<HTMLElement>) => {
      const mine = arrowOf(event.key) !== null || event.key in ends || event.key === "Meta"
      if (mine && !event.currentTarget.matches(":active")) land()
    },
    onBlur: land,
  } as const
}
