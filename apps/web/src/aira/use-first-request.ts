import { useEffect, useRef } from "react"
import { clearFirstRequest } from "@/lib/first-request"

export function useFirstRequest(request: string | undefined, ready: boolean, send: (request: string) => void) {
  const sent = useRef(false)
  useEffect(() => {
    if (request === undefined || sent.current || !ready) return
    let live = true
    queueMicrotask(() => {
      if (!live || sent.current) return
      sent.current = true
      send(request)
      clearFirstRequest()
    })
    return () => {
      live = false
    }
  }, [ready, request])
}
