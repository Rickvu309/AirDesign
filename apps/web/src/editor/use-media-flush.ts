import { flushMedia } from "@airdesign/live"
import { useEffect } from "react"

export function useMediaFlush(deck: string) {
  useEffect(() => {
    void flushMedia(deck)
    const again = () => void flushMedia(deck)
    window.addEventListener("online", again)
    return () => window.removeEventListener("online", again)
  }, [deck])
}
