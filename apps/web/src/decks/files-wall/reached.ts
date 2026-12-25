import { useEffect, useState, type RefObject } from "react"

export function useReached(part: RefObject<Element | null>) {
  const [reached, setReached] = useState(typeof IntersectionObserver === "undefined")
  useEffect(() => {
    if (reached || part.current === null) return undefined
    const watcher = new IntersectionObserver(
      (seen) => {
        if (seen.some(({ isIntersecting }) => isIntersecting)) setReached(true)
      },
      { rootMargin: "100% 0px" },
    )
    watcher.observe(part.current)
    return () => watcher.disconnect()
  }, [part, reached])
  return [reached, () => setReached(true)] as const
}
