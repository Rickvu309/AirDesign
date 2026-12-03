import { useState, useSyncExternalStore } from "react"
import type { EditorClient } from "./use-deck"

export function useRebuildNotice(client: Pick<EditorClient, "subscribe" | "rebuildNotice">) {
  const latest = useSyncExternalStore(client.subscribe, client.rebuildNotice)
  const [dismissed, dismiss] = useState<string | null>(null)
  return {
    notice: latest === dismissed ? null : ("block-edits-dropped" as const),
    dismiss: () => dismiss(latest),
  }
}
