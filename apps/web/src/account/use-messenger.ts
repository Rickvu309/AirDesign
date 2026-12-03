import { useEffect, useSyncExternalStore } from "react"
import { messengerState, startMessenger, subscribeMessenger, updateMessenger } from "@/account/messenger"

function brandColor(): string {
  return getComputedStyle(document.documentElement).getPropertyValue("--primary-strong").trim()
}

function whenIdle(work: () => void): () => void {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(work)
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(work, 0)
  return () => clearTimeout(id)
}

export function useMessenger(path: string, on: boolean): void {
  useEffect(() => {
    if (!on) return
    return whenIdle(() => void startMessenger({ appId: import.meta.env.VITE_INTERCOM_APP_ID, color: brandColor() }))
  }, [on])
  useEffect(() => {
    updateMessenger()
  }, [path])
}

export function useMessengerState() {
  return useSyncExternalStore(subscribeMessenger, messengerState, messengerState)
}
