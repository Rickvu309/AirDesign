import { useEffect, useState } from "react"

export function useHeldSend(waiting: boolean, send: () => void) {
  const [held, setHeld] = useState(false)
  const ready = held && !waiting
  useEffect(() => {
    if (!ready) return
    setHeld(false)
    send()
  }, [ready])
  return { held, hold: () => setHeld(true), release: () => setHeld(false) }
}
