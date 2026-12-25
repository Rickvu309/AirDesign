import { useCallback, useState } from "react"

export type Room = { readonly width: number; readonly height: number }

const none = { width: 0, height: 0 }
export const gap = 12

export function tilesIn({ width, height }: Room, ratio: number) {
  const fit = (columns: number, rows: number) => {
    const across = (width - gap * (columns - 1)) / columns
    const down = (height - gap * (rows - 1)) / rows
    return { columns, width: Math.max(40, Math.floor(Math.min(across, down * ratio))) }
  }
  const [square, line] = [fit(2, 2), fit(4, 1)]
  const best = line.width > square.width ? line : square
  return { ...best, height: Math.floor(best.width / ratio) }
}

export function useRoom() {
  const [room, setRoom] = useState(none)
  const watch = useCallback((element: HTMLElement | null) => {
    if (element === null) return
    const measure = () => {
      const next = { width: element.clientWidth, height: element.clientHeight }
      setRoom((was) => (was.width === next.width && was.height === next.height ? was : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [room, watch] as const
}
