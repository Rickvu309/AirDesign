import { type KeyboardEvent, type MouseEvent, type PointerEvent, useEffect, useRef } from "react"
import { composing } from "@/lib/composing"
import { arrowOf, gestureFor } from "@/lib/gestures"
import type { Limit, PullKind } from "./moment-pull"

type Pulled = {
  readonly given: unknown
  readonly kind: PullKind
  readonly pixels: number
  readonly limit: () => Limit
  readonly snapped: (value: number, limit: Limit) => number
  readonly onDraft: (value: number, past: number) => void
  readonly onDrop: (value: number | null) => void
}
type Held = {
  readonly x: number
  readonly forgets: AbortController
  readonly limit: () => Limit
  to: number
  moving: boolean
  rests?: ReturnType<typeof setTimeout>
}

const slack = 3
const nudge = 0.25
const farther = 4
const idle = 600

export function usePull({ given, kind, pixels, limit, snapped, onDraft, onDrop }: Pulled) {
  const held = useRef<Held | null>(null)
  const pulled = useRef(false)
  useEffect(
    () => () => {
      held.current?.forgets.abort()
      held.current = null
    },
    [given],
  )
  const drop = (keeps: boolean) => {
    const last = held.current
    last?.forgets.abort()
    held.current = null
    if (last?.moving === true) onDrop(keeps && last.to !== 0 ? last.to : null)
  }
  const take = (x: number): Held => {
    let known: Limit | undefined
    const forgets = new AbortController()
    const escape = (event: globalThis.KeyboardEvent) => {
      const leaves = gestureFor(event, "film") === "film-shut" || gestureFor(event, "editor") === "undo"
      if (composing(event) || !leaves || held.current?.moving !== true) return
      event.preventDefault()
      event.stopPropagation()
      drop(false)
    }
    window.addEventListener("keydown", escape, { capture: true, signal: forgets.signal })
    window.addEventListener("pointerdown", () => drop(true), { capture: true, signal: forgets.signal })
    return { x, forgets, limit: () => (known ??= limit()), to: 0, moving: false }
  }
  const move = (now: Held, wanted: number, free: boolean) => {
    const room = now.limit()
    const near = free ? wanted : snapped(wanted, room)
    now.moving = true
    now.to = Math.round(Math.min(room.most, Math.max(room.least, near)) * 100) / 100
    onDraft(now.to, wanted < room.least ? wanted - room.least : Math.max(0, wanted - room.most))
  }
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      pulled.current = false
      if (event.button !== 0) return
      event.stopPropagation()
      if (event.pointerType === "touch") return
      drop(true)
      if (event.target instanceof Element) event.target.setPointerCapture(event.pointerId)
      held.current = take(event.clientX)
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const now = held.current
      if (now === null || event.buttons === 0) return
      const by = event.clientX - now.x
      if (!now.moving && Math.abs(by) < slack) return
      pulled.current = true
      move(now, by / pixels, event.ctrlKey)
    },
    onPointerUp: () => drop(true),
    onPointerCancel: () => drop(false),
    onLostPointerCapture: () => drop(false),
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      if (pulled.current) event.stopPropagation()
      pulled.current = false
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (composing(event)) return
      const step = arrowOf(event.key)
      if (step === null || step.x === 0 || event.altKey || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      event.stopPropagation()
      held.current ??= take(0)
      const { current } = held
      move(current, current.to + step.x * nudge * (event.shiftKey ? farther : 1), true)
      clearTimeout(current.rests)
      current.rests = setTimeout(() => {
        if (held.current === current) drop(true)
      }, idle)
    },
    onBlur: () => drop(true),
    "data-film-pull": kind,
  } as const
}
