import { useState, useSyncExternalStore } from "react"

type Held = { readonly moving?: number; readonly saving?: number; readonly turn: number }

export function openHeldValues<Key>() {
  const values = new Map<Key, Held>()
  const listeners = new Set<() => void>()
  let version = 0
  const put = (key: Key, next: Held) => {
    if (next.moving === undefined && next.saving === undefined) values.delete(key)
    else values.set(key, next)
    version += 1
    for (const listener of listeners) listener()
  }
  let turns = 0
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    version: () => version,
    shown: (key: Key): number | null => values.get(key)?.moving ?? values.get(key)?.saving ?? null,
    saving: (): readonly Key[] => [...values].flatMap(([key, { saving }]) => (saving === undefined ? [] : [key])),
    move: (key: Key, moving: number) => put(key, { turn: 0, ...values.get(key), moving }),
    drop: (key: Key) => {
      const { saving, turn = 0 } = values.get(key) ?? {}
      put(key, saving === undefined ? { turn } : { turn, saving })
    },
    settle: async (key: Key, saving: number, ends: Promise<unknown>) => {
      const turn = ++turns
      put(key, { turn, saving })
      await ends
      const held = values.get(key)
      if (held?.turn === turn) put(key, held.moving === undefined ? { turn } : { turn, moving: held.moving })
    },
  }
}

export type HeldValues<Key> = ReturnType<typeof openHeldValues<Key>>

export function useHeldValues<Key>(): HeldValues<Key> {
  const [values] = useState(openHeldValues<Key>)
  useSyncExternalStore(values.subscribe, values.version, values.version)
  return values
}
