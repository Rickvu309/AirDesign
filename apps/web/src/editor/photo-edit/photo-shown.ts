import type * as doom from "@airdesign/doom"
import { useSyncExternalStore } from "react"

export type PhotoTurn = {
  readonly node: doom.NodeId
  readonly url: string
  readonly degrees: number
  readonly growth: number
  readonly natural: { readonly width: number; readonly height: number }
}

type Writes = readonly doom.Write[]
type Layers = { readonly held: Writes; readonly passing: Writes; readonly turn: PhotoTurn | null }
export type PhotoShown = { readonly writes: Writes; readonly turn: PhotoTurn | null }

const none: Writes = []

function shownOn() {
  let layers: Layers = { held: none, passing: none, turn: null }
  let shown: PhotoShown = { writes: none, turn: null }
  const listeners = new Set<() => void>()
  return {
    get: () => shown,
    set: (next: Partial<Layers>) => {
      layers = { ...layers, ...next }
      const writes = layers.held.length > 0 ? layers.held : layers.passing.length > 0 ? layers.passing : none
      if (writes === shown.writes && layers.turn === shown.turn) return
      shown = { writes, turn: layers.turn }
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

export function photoShown(client: object) {
  const known = kept.get(client)
  if (known !== undefined) return known
  const made = shownOn()
  kept.set(client, made)
  return made
}

export function usePhotoShown(client: object): PhotoShown {
  const shown = photoShown(client)
  return useSyncExternalStore(shown.subscribe, shown.get, shown.get)
}

export const liveWrites = (view: doom.Doom, { writes }: PhotoShown): readonly doom.Write[] =>
  writes.filter(({ node }) => view.nodes.has(node))
