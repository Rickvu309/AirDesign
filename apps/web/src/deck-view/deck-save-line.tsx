import type { DeckStatus, DoomDeck } from "@airdesign/live"
import { CloudOff } from "lucide-react"
import { useSyncExternalStore } from "react"
import { productCopy } from "@/copy/product-copy"

type SaveShown = "saved" | "saving" | "offline" | "unreached" | "unsaved"

const words: Record<SaveShown, string> = {
  saved: productCopy.saved,
  saving: productCopy.saving,
  offline: productCopy.savedOffline,
  unreached: productCopy.savedUnreached,
  unsaved: productCopy.unsaved,
}

export function saveShown(status: DeckStatus, online: boolean): SaveShown {
  if (status.kind === "saved" || status.kind === "saving") return status.kind
  if (status.kind === "storage-failed") return "saving"
  if (status.kind === "offline" && !online) return "offline"
  return status.kind === "offline" || status.kind === "blocked" ? "unreached" : "unsaved"
}

function watchNetwork(change: () => void): () => void {
  window.addEventListener("online", change)
  window.addEventListener("offline", change)
  return () => {
    window.removeEventListener("online", change)
    window.removeEventListener("offline", change)
  }
}

const browserOnline = () => navigator.onLine !== false

export function DeckSaveLine({ client }: { readonly client: Pick<DoomDeck, "status" | "subscribe"> }) {
  const status = useSyncExternalStore(client.subscribe, client.status)
  const online = useSyncExternalStore(watchNetwork, browserOnline)
  const shown = saveShown(status, online)
  return (
    <p
      role="status"
      data-save-status={shown}
      className="flex min-w-0 items-center justify-center gap-1 text-xs leading-4 text-muted-foreground"
    >
      {shown === "offline" ? <CloudOff aria-hidden="true" className="size-3.5 shrink-0" /> : null}
      <span className="truncate">{words[shown]}</span>
    </p>
  )
}
