import { useCallback, useRef, useState } from "react"

export function useChangedState<T>(first: T) {
  const [value, setValue] = useState(first)
  const latest = useRef(first)
  const set = useCallback((next: T) => {
    if (Object.is(next, latest.current)) return
    latest.current = next
    setValue(() => next)
  }, [])
  return [value, set] as const
}
