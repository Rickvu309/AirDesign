import type * as doom from "@airdesign/doom"
import { useSyncExternalStore } from "react"

type Writes = readonly doom.Write[]

const none: Writes = []

function shownOn() {
  let writes: Writes = none
  const listeners = new Set<() => void>()
  return {
    get: () => writes,
    set: (next: Writes) => {
      const kept = next.length === 0 ? none : next
      if (kept === writes) return
      writes = kept
      for (const changed of listeners) changed()
    },
    subscribe: (changed: () => void) => {
      listeners.add(changed)
      return () => {
        listeners.delete(changed)
      }
    },
  }
}

const kept = new WeakMap<object, ReturnType<typeof shownOn>>()

export function designShown(client: object) {
  const known = kept.get(client)
  if (known !== undefined) return known
  const made = shownOn()
  kept.set(client, made)
  return made
}

export function useDesignShown(client: object): Writes {
  const shown = designShown(client)
  return useSyncExternalStore(shown.subscribe, shown.get, shown.get)
}
