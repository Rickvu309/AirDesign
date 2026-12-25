import { type KeyboardEvent, type PointerEvent, useEffect, useRef } from "react"
import { cn } from "@/lib/class-names"
import type { BarSize } from "./photo-parts"

const restAfterKeys = 500

const directions: Readonly<Record<string, 1 | -1>> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }

type Held = { readonly onChange: (value: number) => void; readonly onRest: (value: number) => void }

function useRest(onRest: (value: number) => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const waiting = useRef<number | null>(null)
  const latest = useRef(onRest)
  useEffect(() => {
    latest.current = onRest
  })
  const flush = () => {
    clearTimeout(timer.current)
    const value = waiting.current
    waiting.current = null
    if (value !== null) latest.current(value)
  }
  useEffect(() => () => flush(), [])
  return {
    flush,
    later: (value: number) => {
      waiting.current = value
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, restAfterKeys)
    },
  }
}

function keyedValue(
  event: KeyboardEvent,
  value: number,
  { min, max, step, far }: { min: number; max: number; step: number; far: number },
): number | null {
  const direction = directions[event.key]
  const next =
    direction !== undefined
      ? value + direction * (event.shiftKey ? far : step)
      : event.key === "Home"
        ? min
        : event.key === "End"
          ? max
          : null
  return next === null ? null : Math.min(max, Math.max(min, Math.round(next * 10) / 10))
}

export function PhotoSlider({
  label,
  words,
  value,
  min,
  max,
  mark,
  size,
  narrow = false,
  onChange,
  onRest,
}: {
  readonly label: string
  readonly words: string
  readonly value: number
  readonly min: number
  readonly max: number
  readonly mark?: number
  readonly size: BarSize
  readonly narrow?: boolean
} & Held) {
  const rail = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const rest = useRest(onRest)
  const share = `${String(((value - min) / (max - min)) * 100)}%`
  const valueAt = (event: PointerEvent) => {
    const box = rail.current!.getBoundingClientRect()
    const raw = min + ((event.clientX - box.left) / box.width) * (max - min)
    const near = mark !== undefined && Math.abs(raw - mark) < (max - min) / 32 ? mark : Math.round(raw)
    return Math.min(max, Math.max(min, near))
  }
  return (
    <div
      role="slider"
      tabIndex={0}
      data-photo-first=""
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      aria-valuetext={words}
      className={cn(
        "relative mx-1 cursor-pointer touch-none rounded-lg",
        size === "pointer" ? "h-8" : "h-11",
        size === "phone" ? "min-w-0 flex-1" : narrow ? "w-28" : "w-54",
      )}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        dragging.current = true
        onChange(valueAt(event))
      }}
      onPointerMove={(event) => {
        if (dragging.current) onChange(valueAt(event))
      }}
      onPointerUp={(event) => {
        if (!dragging.current) return
        dragging.current = false
        onRest(valueAt(event))
      }}
      onPointerCancel={() => {
        if (!dragging.current) return
        dragging.current = false
        onRest(value)
      }}
      onBlur={rest.flush}
      onKeyDown={(event) => {
        const next = keyedValue(event, value, { min, max, step: 2, far: 10 })
        if (next === null) return
        event.preventDefault()
        event.stopPropagation()
        onChange(next)
        rest.later(next)
      }}
    >
      <div ref={rail} className="absolute inset-x-2 top-1/2 -mt-0.5 h-1 rounded-full bg-line">
        <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: share }} />
        {mark === undefined ? null : (
          <div
            className="absolute -top-1 -ml-px h-3 w-0.5 rounded-full bg-faint"
            style={{ left: `${String(((mark - min) / (max - min)) * 100)}%` }}
          />
        )}
        <div
          className="absolute -top-1.5 -ml-2 size-4 rounded-full bg-white shadow-[0_0_0_1px_var(--field-edge),0_1px_3px_var(--black-20)]"
          style={{ left: share }}
        />
      </div>
    </div>
  )
}

const degreeWidth = 14
const settleAt = 0.25

const ticks = Array.from({ length: 31 }, (_, at) => at - 15)
const minor = ticks
  .filter((at) => at % 5 !== 0)
  .map((at) => `M${String(at * degreeWidth)} 12v8`)
  .join("")
const major = ticks
  .filter((at) => at % 5 === 0)
  .map((at) => `M${String(at * degreeWidth)} 9v14`)
  .join("")

export function TurnDial({
  label,
  words,
  value,
  most,
  size,
  onChange,
  onRest,
}: {
  readonly label: string
  readonly words: string
  readonly value: number
  readonly most: number
  readonly size: BarSize
} & Held) {
  const drag = useRef<{ readonly x: number; readonly from: number } | null>(null)
  const rest = useRest(onRest)
  const turned = (event: PointerEvent, { x, from }: { readonly x: number; readonly from: number }) => {
    const raw = from - (event.clientX - x) / degreeWidth
    if (Math.abs(raw) < settleAt) return 0
    return Math.min(most, Math.max(-most, Math.round(raw * 10) / 10))
  }
  return (
    <div
      role="slider"
      tabIndex={0}
      data-photo-first=""
      aria-label={label}
      aria-valuemin={-most}
      aria-valuemax={most}
      aria-valuenow={value}
      aria-valuetext={words}
      className={cn(
        "relative cursor-ew-resize touch-none rounded-lg",
        size === "phone" ? "h-11 min-w-0 flex-1" : size === "finger" ? "h-11 w-60" : "h-8 w-60",
      )}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { x: event.clientX, from: value }
      }}
      onPointerMove={(event) => {
        if (drag.current !== null) onChange(turned(event, drag.current))
      }}
      onPointerUp={(event) => {
        const from = drag.current
        drag.current = null
        if (from !== null) onRest(turned(event, from))
      }}
      onPointerCancel={() => {
        if (drag.current !== null) onRest(value)
        drag.current = null
      }}
      onBlur={rest.flush}
      onKeyDown={(event) => {
        const next = keyedValue(event, value, { min: -most, max: most, step: 0.1, far: 1 })
        if (next === null) return
        event.preventDefault()
        event.stopPropagation()
        onChange(next)
        rest.later(next)
      }}
    >
      <div className="photo-dial-ends absolute inset-0 overflow-clip">
        <svg
          aria-hidden="true"
          width={1}
          height={32}
          className="absolute top-1/2 left-1/2 -mt-4 overflow-visible"
          style={{ transform: `translateX(${String(-value * degreeWidth)}px)` }}
        >
          <path d={minor} stroke="var(--faint)" strokeWidth={1} opacity={0.6} />
          <path d={major} stroke="var(--quiet)" strokeWidth={1.25} />
        </svg>
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -mt-2.5 -ml-px h-5 w-0.5 rounded-full bg-primary-strong"
      />
    </div>
  )
}
