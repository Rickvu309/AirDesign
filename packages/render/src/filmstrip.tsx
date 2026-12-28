import { useEffect, useRef, useState, type ReactNode } from "react"

const grayscaleAntialiasing = { willChange: "transform" } as const

type SharedObserver = {
  readonly ctor: typeof IntersectionObserver
  readonly observer: IntersectionObserver
  readonly listeners: Map<Element, (near: boolean) => void>
  observing: Element | null
}

const sharedObservers = new WeakMap<Element | Document, SharedObserver>()

function observeCell(cell: Element, root: Element | null, onChange: (near: boolean) => void): () => void {
  const key: Element | Document = root ?? cell.ownerDocument
  const ctor = IntersectionObserver
  let shared = sharedObservers.get(key)
  if (shared === undefined || shared.ctor !== ctor) {
    const listeners = new Map<Element, (near: boolean) => void>()
    const created: SharedObserver = {
      ctor,
      observer: new ctor(
        (entries) => {
          const latest = new Map<Element, boolean>()
          let untargeted: boolean | undefined
          for (const entry of entries) {
            if (entry.target instanceof Element) latest.set(entry.target, entry.isIntersecting)
            else if (created.observing !== null) latest.set(created.observing, entry.isIntersecting)
            else untargeted = entry.isIntersecting
          }
          if (untargeted !== undefined) {
            for (const listener of listeners.values()) listener(untargeted)
          }
          for (const [target, near] of latest) listeners.get(target)?.(near)
        },
        { root, rootMargin: "200px 0px" },
      ),
      listeners,
      observing: null,
    }
    shared = created
    sharedObservers.set(key, shared)
  }
  const active = shared
  active.listeners.set(cell, onChange)
  active.observing = cell
  try {
    active.observer.observe(cell)
  } finally {
    active.observing = null
  }
  return () => {
    active.listeners.delete(cell)
    if (typeof active.observer.unobserve === "function") active.observer.unobserve(cell)
    if (active.listeners.size === 0) {
      active.observer.disconnect()
      if (sharedObservers.get(key) === active) sharedObservers.delete(key)
    }
  }
}

export function Filmstrip(props: {
  readonly width: number
  readonly height: number
  readonly paint: () => ReactNode
  readonly className?: string
}) {
  const cellRef = useRef<HTMLDivElement>(null)
  const paint = useRef(props.paint)
  const [shown, setShown] = useState(false)
  paint.current = props.paint

  useEffect(() => {
    const cell = cellRef.current
    if (cell === null || typeof IntersectionObserver !== "function") return
    let pending: number | null = null
    let generation = 0
    const schedule = (near: boolean) => {
      generation += 1
      if (pending !== null) {
        cancelAnimationFrame(pending)
        pending = null
      }
      if (!near) {
        setShown(false)
        return
      }
      const ticket = generation
      pending = requestAnimationFrame(() => {
        pending = null
        if (ticket !== generation) return
        setShown(true)
      })
    }

    const root = cell.closest("[data-slide-list]")
    const stop = observeCell(cell, root instanceof Element ? root : null, schedule)

    return () => {
      generation += 1
      if (pending !== null) cancelAnimationFrame(pending)
      stop()
    }
  }, [])

  return (
    <div
      ref={cellRef}
      aria-hidden="true"
      className={props.className}
      data-slide-card
      data-slide-thumb
      style={{
        ...(shown ? grayscaleAntialiasing : {}),
        contentVisibility: "auto",
        containIntrinsicSize: `auto ${props.width}px auto ${props.height}px`,
        width: props.width,
        height: props.height,
        pointerEvents: "none",
      }}
    >
      {shown ? paint.current() : null}
    </div>
  )
}
