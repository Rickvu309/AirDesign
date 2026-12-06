import { useEffect, useRef, useState, type ReactNode } from "react"

const grayscaleAntialiasing = { willChange: "transform" } as const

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
    const observer = new IntersectionObserver(
      (entries) => {
        schedule(entries.some((entry) => entry.isIntersecting))
      },
      { root: root instanceof Element ? root : null, rootMargin: "200px 0px" },
    )
    observer.observe(cell)

    return () => {
      generation += 1
      if (pending !== null) cancelAnimationFrame(pending)
      observer.disconnect()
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
