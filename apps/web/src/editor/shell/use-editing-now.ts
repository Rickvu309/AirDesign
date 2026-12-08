import type * as doom from "@airdesign/doom"
import { useEffect, useState } from "react"
import type { LiveView } from "@/lib/doom-slice"
import { editingNow, heardWrites, quietIn } from "./editing-now"

export type EditingRuns = {
  readonly subscribe: (changed: () => void) => () => void
  readonly runs: () => ReadonlySet<string>
}

type Heard = LiveView & { readonly caught: () => doom.Rev }

const sameRuns = (held: ReadonlySet<string>, next: ReadonlySet<string>) =>
  held.size === next.size && [...next].every((id) => held.has(id))

function heardRuns(client: Heard, now: () => number) {
  let seen = client.view()
  let heard = heardWrites(new Map(), seen, now(), client.caught())
  let shown = editingNow(heard, now())
  let timer: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()
  const look = () => {
    const view = client.view()
    if (view !== seen) {
      seen = view
      heard = heardWrites(heard, view, now(), client.caught())
    }
    const next = editingNow(heard, now())
    if (!sameRuns(shown, next)) {
      shown = next
      for (const changed of listeners) changed()
    }
    clearTimeout(timer)
    const wait = quietIn(heard, now())
    timer = wait === undefined ? undefined : setTimeout(look, wait)
  }
  const runs: EditingRuns = {
    subscribe: (changed) => {
      listeners.add(changed)
      return () => listeners.delete(changed)
    },
    runs: () => shown,
  }
  const start = () => {
    look()
    const stop = client.subscribe(() => queueMicrotask(look))
    return () => {
      stop()
      clearTimeout(timer)
    }
  }
  return { runs, start }
}

export function useEditingNow(client: Heard, now: () => number): EditingRuns {
  const [heard] = useState(() => heardRuns(client, now))
  useEffect(heard.start, [heard])
  return heard.runs
}
