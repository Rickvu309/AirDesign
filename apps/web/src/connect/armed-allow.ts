import { useEffect, useRef, useState, type MouseEvent } from "react"

export const settleMs = 500

function seen(): boolean {
  return document.visibilityState === "visible" && document.hasFocus()
}

function meant(event: Event): boolean {
  if (event.type !== "pointerdown") return true
  return "pointerType" in event && (event.pointerType === "touch" || event.pointerType === "pen")
}

export function useArmedAllow(onAllow: (() => void) | undefined, wait = settleMs) {
  const [settled, setSettled] = useState(false)
  const [refused, setRefused] = useState(false)
  const ready = useRef(false)
  const moved = useRef(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const disarm = () => {
      clearTimeout(timer)
      timer = undefined
      ready.current = false
      moved.current = false
      setSettled(false)
    }
    const start = () => {
      if (!seen()) {
        disarm()
        return
      }
      if (ready.current || timer !== undefined) return
      timer = setTimeout(() => {
        timer = undefined
        ready.current = true
        setSettled(true)
      }, wait)
    }
    const intent = (event: Event) => {
      if (ready.current && meant(event)) moved.current = true
    }
    const intents = ["pointermove", "pointerdown", "keydown"] as const
    window.addEventListener("focus", start)
    window.addEventListener("blur", disarm)
    document.addEventListener("visibilitychange", start)
    for (const name of intents) window.addEventListener(name, intent, true)
    start()
    return () => {
      clearTimeout(timer)
      window.removeEventListener("focus", start)
      window.removeEventListener("blur", disarm)
      document.removeEventListener("visibilitychange", start)
      for (const name of intents) window.removeEventListener(name, intent, true)
    }
  }, [wait])

  return {
    settled,
    refused,
    allow: (event: MouseEvent) => {
      if (ready.current && (moved.current || event.detail === 0)) onAllow?.()
      else setRefused(true)
    },
  }
}
