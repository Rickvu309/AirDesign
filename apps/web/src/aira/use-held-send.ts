import { useEffect, useState } from "react"

export function useHeldSend<T>(waiting: boolean, send: (kept: T) => void) {
  const [kept, setKept] = useState<{ readonly value: T } | null>(null)
  const ready = kept !== null && !waiting
  useEffect(() => {
    if (!ready) return
    const onceTheTabStays = setTimeout(() => {
      setKept(null)
      send(kept.value)
    })
    return () => clearTimeout(onceTheTabStays)
  }, [ready])
  return { held: kept !== null, hold: (value: T) => setKept({ value }), release: () => setKept(null) }
}
