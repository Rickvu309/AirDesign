import type { DeckStatus, DoomDeck } from "@airdesign/live"
import { useEffect, useSyncExternalStore } from "react"
import { productCopy } from "@/copy/product-copy"

export type SaveStatus = "saved" | "saving" | "offline" | "unreached" | "unsaved"
type SaveNotice =
  | "storage-failed"
  | "set-aside"
  | "set-aside-one"
  | "set-aside-too-large"
  | "account-full"
  | "deck-full"
  | "size-full"
export type Saving = { readonly status: DeckStatus; readonly online: boolean }
export type SaveShown = { readonly notice: SaveNotice | null; readonly save: SaveStatus }

export const saveWords: Readonly<Record<SaveStatus, string>> = {
  saved: productCopy.saved,
  saving: productCopy.saving,
  offline: productCopy.savedOffline,
  unreached: productCopy.savedUnreached,
  unsaved: productCopy.unsaved,
}

const setAsideMilliseconds = 10_000

export function saveShown({ status, online }: Saving): SaveShown {
  if (status.kind === "saved" && !online) return { notice: null, save: "offline" }
  if (status.kind === "saved" || status.kind === "saving") return { notice: null, save: status.kind }
  if (status.kind === "storage-failed") return { notice: "storage-failed", save: "saving" }
  if (status.kind === "offline" && !online) return { notice: null, save: "offline" }
  if (status.kind === "offline" || status.kind === "failing" || status.kind === "blocked")
    return { notice: null, save: "unreached" }
  if (status.full !== undefined) return { notice: `${status.full}-full`, save: "unsaved" }
  const notice = status.tooLarge ? "set-aside-too-large" : status.edits === 1 ? "set-aside-one" : "set-aside"
  return { notice, save: "unsaved" }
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

export type SaveSource = {
  readonly client: Pick<DoomDeck, "status" | "subscribe">
  readonly sample?: Saving | undefined
}

function useSaveRead<T>({ client, sample }: SaveSource, read: (shown: SaveShown) => T): T {
  const online = useSyncExternalStore(watchNetwork, browserOnline)
  return useSyncExternalStore(client.subscribe, () => read(saveShown(sample ?? { status: client.status(), online })))
}

export function useSaveStatus(source: SaveSource): SaveStatus {
  return useSaveRead(source, (shown) => shown.save)
}

export function useSaveNotice(client: Pick<DoomDeck, "status" | "subscribe" | "clearNotices">, sample?: Saving) {
  const notice = useSaveRead({ client, sample }, (shown) => shown.notice)
  const aside = useSyncExternalStore(client.subscribe, () => {
    const status = client.status()
    return sample === undefined && status.kind === "set-aside" ? status : null
  })
  useEffect(() => {
    if (aside === null) return
    const clear = window.setTimeout(() => client.clearNotices(), setAsideMilliseconds)
    return () => window.clearTimeout(clear)
  }, [aside, client])
  return notice
}

export function useSaveShown(
  client: Pick<DoomDeck, "status" | "subscribe" | "clearNotices">,
  sample?: Saving,
): SaveShown {
  const status = useSyncExternalStore(client.subscribe, client.status)
  const online = useSyncExternalStore(watchNetwork, browserOnline)
  const aside = sample === undefined && status.kind === "set-aside" ? status : null
  useEffect(() => {
    if (aside === null) return
    const clear = window.setTimeout(() => client.clearNotices(), setAsideMilliseconds)
    return () => window.clearTimeout(clear)
  }, [aside, client])
  return saveShown(sample ?? { status, online })
}
