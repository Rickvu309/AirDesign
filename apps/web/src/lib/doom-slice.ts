import type * as doom from "@airdesign/doom"
import { useRef, useSyncExternalStore } from "react"

export type LiveView = {
  readonly view: () => doom.Doom
  readonly subscribe: (changed: () => void) => () => void
}

type Held<T> = {
  readonly view: doom.Doom
  readonly select: (view: doom.Doom) => T
  readonly same: (held: T, next: T) => boolean
  readonly value: T
}

export function useDoomSlice<T>(
  client: LiveView,
  select: (view: doom.Doom) => T,
  same: (held: T, next: T) => boolean = Object.is,
): T {
  const held = useRef<Held<T> | null>(null)
  const read = () => {
    const view = client.view()
    const was = held.current
    const kept = was !== null && was.select === select && was.same === same
    if (kept && was.view === view) return was.value
    const next = select(view)
    const value = kept && same(was.value, next) ? was.value : next
    held.current = { view, select, same, value }
    return value
  }
  return useSyncExternalStore(client.subscribe, read, read)
}

const wholeView = (view: doom.Doom) => view
const noView = () => null

export function useViewWhile(client: LiveView, shown: boolean): doom.Doom {
  return useDoomSlice(client, shown ? wholeView : noView) ?? client.view()
}

export function sameIds<T>(held: readonly T[], next: readonly T[]): boolean {
  return held.length === next.length && held.every((each, at) => each === next[at])
}
