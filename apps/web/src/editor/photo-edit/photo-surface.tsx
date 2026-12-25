import { type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react"
import { photoCopy } from "@/copy/photo-copy"
import { composing, typing } from "@/lib/composing"
import { arrowOf, gestureFor } from "@/lib/gestures"
import { lessMotion } from "./photo-passage"
import type { Stroke } from "./photo-shape"
import type { Box, PhotoPlace } from "./use-photo-place"

export type Natural = { readonly width: number; readonly height: number }

const near = 12
const far = 40
const room = {
  editor: { side: 80, top: 48, bottom: 104 },
  phone: { side: 28, top: 76, bottom: 210 },
} as const

export function surfaceBox({ region }: PhotoPlace, natural: Natural, phone: boolean): Box {
  const { side, top, bottom } = phone ? room.phone : room.editor
  const [w, h] = [Math.max(80, region.width - 2 * side), Math.max(80, region.height - top - bottom)]
  const scale = Math.min(w / natural.width, h / natural.height)
  const [width, height] = [natural.width * scale, natural.height * scale]
  return { left: (region.width - width) / 2, top: top + (h - height) / 2, width, height }
}

function useFlight(from: Box, to: Box): string | undefined {
  const [landed, setLanded] = useState(lessMotion)
  useEffect(() => {
    if (landed) return
    const frame = requestAnimationFrame(() => setLanded(true))
    return () => cancelAnimationFrame(frame)
  }, [landed])
  if (landed) return undefined
  const x = from.left + from.width / 2 - to.left - to.width / 2
  const y = from.top + from.height / 2 - to.top - to.height / 2
  return `translate(${String(x)}px, ${String(y)}px) scale(${String(from.width / to.width)})`
}

export function PhotoSurface({
  box,
  from,
  onAway,
  children,
}: {
  readonly box: Box
  readonly from: Box
  readonly onAway: () => void
  readonly children: ReactNode
}) {
  const flight = useFlight(from, box)
  return (
    <div
      data-photo-surface=""
      className="photo-surface pointer-events-auto absolute inset-0 touch-none overflow-clip select-none"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onAway()
      }}
    >
      <div
        className="photo-flight absolute"
        style={{ left: box.left, top: box.top, width: box.width, height: box.height, transform: flight }}
      >
        {children}
      </div>
    </div>
  )
}

export function StillPhoto({
  url,
  turn = 0,
  growth = 1,
}: {
  readonly url: string
  readonly turn?: number
  readonly growth?: number
}) {
  return (
    <div className="absolute inset-0 overflow-clip" style={{ background: "var(--fill-transparency)" }}>
      <img
        src={url}
        alt=""
        draggable={false}
        className="size-full"
        style={turn === 0 ? undefined : { transform: `rotate(${String(turn)}deg) scale(${String(growth)})` }}
      />
    </div>
  )
}

const pathOf = (stroke: Stroke, box: Box) => {
  const [first, ...rest] = stroke.points.map(
    ({ x, y }) => `${(x * box.width).toFixed(1)} ${(y * box.height).toFixed(1)}`,
  )
  return `M${first ?? "0 0"}${rest.length === 0 ? "h.01" : rest.map((spot) => `L${spot}`).join("")}`
}

export function BrushLayer({
  box,
  strokes,
  onStrokes,
  brush,
  filling,
  onErase,
  onSay,
}: {
  readonly box: Box
  readonly strokes: readonly Stroke[]
  readonly onStrokes: (change: (held: readonly Stroke[]) => readonly Stroke[]) => void
  readonly brush: number
  readonly filling: boolean
  readonly onErase: () => void
  readonly onSay: (text: string) => void
}) {
  const layer = useRef<HTMLDivElement>(null)
  const drawing = useRef<number | null>(null)
  const [ring, setRing] = useState<{ readonly x: number; readonly y: number } | null>(null)
  const [pen, setPen] = useState<number | null>(null)
  const down = pen === strokes.length && !filling
  if (pen !== null && !down) setPen(null)
  useLayoutEffect(() => layer.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    const element = layer.current
    if (element === null) return
    const leave = () => setRing(null)
    element.addEventListener("pointerleave", leave)
    return () => element.removeEventListener("pointerleave", leave)
  }, [])
  const latest = useRef({ strokes, onStrokes, filling })
  useLayoutEffect(() => {
    latest.current = { strokes, onStrokes, filling }
  })
  useEffect(() => {
    const undo = (event: KeyboardEvent) => {
      const now = latest.current
      if (composing(event) || typing(event.target)) return
      if (now.filling || now.strokes.length === 0 || gestureFor(event, "editor") !== "undo") return
      event.preventDefault()
      event.stopPropagation()
      now.onStrokes((held) => held.slice(0, -1))
    }
    window.addEventListener("keydown", undo, true)
    return () => window.removeEventListener("keydown", undo, true)
  }, [])
  const spotOf = (event: { readonly clientX: number; readonly clientY: number }) => {
    const rect = layer.current!.getBoundingClientRect()
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height }
  }
  const kept = ({ x, y }: { readonly x: number; readonly y: number }) => ({
    x: Math.min(1, Math.max(0, x)),
    y: Math.min(1, Math.max(0, y)),
  })
  const extend = (points: Stroke["points"]) =>
    onStrokes((held) => {
      const last = held.at(-1)
      return last === undefined ? held : [...held.slice(0, -1), { ...last, points: [...last.points, ...points] }]
    })
  const begin = (spot: { readonly x: number; readonly y: number }) =>
    onStrokes((held) => [...held, { width: brush / box.width, points: [spot] }])
  const move = (event: PointerEvent) => {
    if (event.pointerType !== "touch" || drawing.current === event.pointerId) setRing(kept(spotOf(event)))
    if (drawing.current !== event.pointerId) return
    const events = event.nativeEvent.getCoalescedEvents?.() ?? []
    extend((events.length === 0 ? [event.nativeEvent] : events).map((each) => kept(spotOf(each))))
  }
  const end = (event: PointerEvent) => {
    if (drawing.current !== event.pointerId) return
    drawing.current = null
    if (event.pointerType === "touch") setRing(null)
  }
  return (
    <div
      ref={layer}
      role="application"
      tabIndex={0}
      aria-label={photoCopy.brushArea}
      data-photo-brush=""
      className="absolute inset-0 touch-none outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      style={{ cursor: filling ? "default" : "none" }}
      onPointerDown={(event) => {
        if (event.button !== 0 || filling || drawing.current !== null) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drawing.current = event.pointerId
        const spot = kept(spotOf(event))
        setRing(spot)
        begin(spot)
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={(event) => {
        if (composing(event)) return
        const step = arrowOf(event.key)
        if (event.metaKey || event.ctrlKey || event.altKey || filling) return
        if (step === null && event.key !== " " && event.key !== "Enter") return
        event.preventDefault()
        event.stopPropagation()
        const at = ring ?? { x: 0.5, y: 0.5 }
        if (step !== null) {
          const by = event.shiftKey ? far : near
          const next = kept({ x: at.x + (step.x * by) / box.width, y: at.y + (step.y * by) / box.height })
          setRing(next)
          if (down) extend([next])
        } else if (event.key === " ") {
          if (event.repeat) return
          setRing(at)
          if (!down) begin(at)
          setPen(down ? null : strokes.length + 1)
          onSay(down ? photoCopy.brushUp : photoCopy.brushDown)
        } else {
          setPen(null)
          onErase()
        }
      }}
    >
      <svg
        aria-hidden="true"
        width={box.width}
        height={box.height}
        className="photo-strokes pointer-events-none absolute inset-0 overflow-clip"
        fill="none"
        stroke="var(--primary)"
        strokeLinecap="round"
        strokeLinejoin="round"
        data-filling={filling ? "" : undefined}
      >
        {strokes.map((stroke, at) => (
          <path key={at} d={pathOf(stroke, box)} strokeWidth={stroke.width * box.width} />
        ))}
      </svg>
      {ring === null || filling ? null : (
        <span
          aria-hidden="true"
          data-photo-ring=""
          className="pointer-events-none absolute rounded-full border border-white bg-primary/18 shadow-[0_0_0_1px_var(--black-20),inset_0_0_0_1px_var(--black-20)]"
          style={{
            width: brush,
            height: brush,
            left: ring.x * box.width - brush / 2,
            top: ring.y * box.height - brush / 2,
          }}
        />
      )}
    </div>
  )
}
