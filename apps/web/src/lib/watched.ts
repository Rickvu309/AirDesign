import { useLayoutEffect, useState } from "react"

export type Watched<T> = {
  readonly get: () => T
  readonly subscribe: (changed: () => void) => () => void
}

export function watchedValue<T>(first: T): Watched<T> & { readonly set: (next: T) => void } {
  let value = first
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set: (next) => {
      if (Object.is(next, value)) return
      value = next
      for (const changed of listeners) changed()
    },
    subscribe: (changed) => {
      listeners.add(changed)
      return () => listeners.delete(changed)
    },
  }
}

export function useWatchedValue<T>(watched: Watched<T>): T {
  const [value, setValue] = useState(watched.get)
  useLayoutEffect(() => {
    const changed = () => setValue(watched.get)
    const stop = watched.subscribe(changed)
    changed()
    return stop
  }, [watched])
  return value
}
