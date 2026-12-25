import { useCallback, useState } from "react"

const none = { width: 0, height: 0 }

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
