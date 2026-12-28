import { type KeyboardEvent, type PointerEvent, useRef } from "react"
import { filmCopy } from "@/copy/film-copy"
import type { AnyFilm } from "@/film-read/read-film"
import { composing } from "@/lib/composing"
import { arrowOf } from "@/lib/gestures"
import { lengthOf, timeShown } from "./film-time"

export function SeekLine({
  film,
  frame,
  disabled,
  onHold,
  onSeek,
  onRelease,
}: {
  readonly film: AnyFilm
  readonly frame: number
  readonly disabled: boolean
  readonly onHold: () => void
  readonly onSeek: (frame: number) => void
  readonly onRelease: () => void
}) {
  const held = useRef(false)
  const last = lengthOf(film) - 1
  const seek = (to: number) => onSeek(Math.min(last, Math.max(0, Math.round(to))))
  const under = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    seek(((event.clientX - left) / width) * last)
  }
  const drop = () => {
    if (!held.current) return
    held.current = false
    onRelease()
  }
  const step = (event: KeyboardEvent) => {
    if (disabled || composing(event) || event.altKey || event.ctrlKey || event.metaKey) return
    const arrow = arrowOf(event.key)
    const to = event.key === "Home" ? 0 : event.key === "End" ? last : arrow && frame + (arrow.x - arrow.y) * film.fps
    if (to === null) return
    event.preventDefault()
    event.stopPropagation()
    onHold()
    seek(to)
    onRelease()
  }
  const share = last <= 0 ? 0 : frame / last
  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={filmCopy.watch.seek}
      aria-disabled={disabled}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={frame}
      aria-valuetext={filmCopy.watch.at(timeShown(frame, film.fps), timeShown(last + 1, film.fps))}
      data-film-seek
      className="group/seek relative flex h-11 min-w-0 flex-1 cursor-pointer touch-none items-center rounded-md outline-none aria-disabled:pointer-events-none"
      onKeyDown={step}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        held.current = true
        onHold()
        under(event)
      }}
      onPointerMove={(event) => {
        if (held.current) under(event)
      }}
      onPointerUp={drop}
      onPointerCancel={drop}
      onLostPointerCapture={drop}
    >
      <span className="relative h-1 w-full overflow-hidden rounded-full bg-black/12">
        <span
          className="absolute inset-0 origin-left bg-foreground"
          style={{ transform: `scaleX(${String(share)})` }}
        />
      </span>
      <span
        aria-hidden="true"
        className="absolute size-3 -translate-x-1/2 rounded-full bg-foreground group-focus-visible/seek:ring-3 group-focus-visible/seek:ring-ring/50 group-aria-disabled/seek:hidden"
        style={{ left: `${String(share * 100)}%` }}
      />
    </div>
  )
}
