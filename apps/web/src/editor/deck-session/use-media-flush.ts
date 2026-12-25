import { flushMedia } from "@airdesign/live"
import { useEffect, useState, useSyncExternalStore } from "react"

const refusals = new Map<string, number>()
const listeners = new Set<() => void>()

export function pictureRefusals(deck: string): number {
  return refusals.get(deck) ?? 0
}

export function onPictureRefused(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function flushPictures(deck: string): Promise<void> {
  const { refused } = await flushMedia(deck)
  if (refused > 0) pictureRefused(deck)
}

export function pictureRefused(deck: string): void {
  refusals.set(deck, pictureRefusals(deck) + 1)
  for (const listener of listeners) listener()
}

export function useMediaFlush(deck: string): "picture-refused" | null {
  useEffect(() => {
    void flushPictures(deck)
    const again = () => void flushPictures(deck)
    window.addEventListener("online", again)
    return () => window.removeEventListener("online", again)
  }, [deck])
  const count = useSyncExternalStore(onPictureRefused, () => pictureRefusals(deck))
  const [seen, setSeen] = useState(count)
  useEffect(() => {
    if (count === seen) return
    const clear = window.setTimeout(() => setSeen(count), 6000)
    return () => window.clearTimeout(clear)
  }, [count, seen])
  return count > seen ? "picture-refused" : null
}
