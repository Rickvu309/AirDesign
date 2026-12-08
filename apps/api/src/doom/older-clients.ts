import { clientFormat, olderClient } from "@airdesign/catalog"

import type { Track } from "../signals/signals.js"

export type Surface = "app" | "chat" | "present" | "guest"

export type CountClient = (email: string | undefined, raw: unknown, surface: Surface) => void

export const countedEvery = 60 * 60 * 1000

const remembered = 10_000

export function clientCounter(track: Track, now: () => number): CountClient {
  const counted = new Map<string, number>()
  return (email, raw, surface) => {
    const format = clientFormat(raw)
    if (!olderClient(format)) return
    const key = JSON.stringify([email ?? null, surface, format])
    const at = now()
    const last = counted.get(key)
    if (last !== undefined && at - last < countedEvery) return
    if (counted.size >= remembered) counted.clear()
    counted.set(key, at)
    track(email, { event: "deck_client", properties: { format: String(format), surface } })
  }
}
