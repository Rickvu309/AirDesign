import { lazy, Suspense, useDeferredValue, useEffect, useState, type ComponentType } from "react"
import type { DaydreamHandle, DaydreamProps } from "@/daydream/dreamscape"

export type { DaydreamHandle }

const nothing: ComponentType<DaydreamProps> = () => null

const Dreamscape = lazy(async (): Promise<{ default: ComponentType<DaydreamProps> }> => {
  try {
    return await import("@/daydream/dreamscape")
  } catch {
    return { default: nothing }
  }
})

const roomy = "(min-width: 768px)"

export function Daydream({ box, text, ...props }: Omit<DaydreamProps, "box"> & { readonly box: HTMLElement | null }) {
  const [painted, setPainted] = useState(false)
  const heard = useDeferredValue(text)
  const [fits, setFits] = useState(false)
  useEffect(() => {
    const query = window.matchMedia?.(roomy)
    if (query === undefined) return
    const measure = () => setFits(query.matches)
    measure()
    query.addEventListener("change", measure)
    const frame = requestAnimationFrame(() => setPainted(true))
    return () => {
      query.removeEventListener("change", measure)
      cancelAnimationFrame(frame)
    }
  }, [])
  if (!painted || !fits || box === null) return null
  return (
    <Suspense>
      <Dreamscape {...props} text={heard} box={box} />
    </Suspense>
  )
}
