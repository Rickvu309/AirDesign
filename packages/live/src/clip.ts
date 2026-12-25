import { type Clipboard, clipping, foldToJson, type NodeId, readFold, readNodeId } from "@airdesign/doom"
import { scoped } from "./device.js"
import { readSlot, writeSlot } from "./store.js"

const clipKey = "\u0003clipboard"

export type Clip = Pick<Clipboard, "view" | "roots"> & { readonly deck: string }

export function shelveClip(mark: string, { view, roots, deck }: Clip): Promise<void> {
  return writeSlot(clipKey, { mark, deck, roots, fold: foldToJson(clipping({ view, roots })) })
}

export function dropClip(store: IDBObjectStore, account: string, deck: string): void {
  const key = scoped(account, clipKey)
  const request = store.get(key)
  request.onsuccess = () => {
    if ((request.result as { readonly deck?: unknown } | undefined)?.deck === deck) store.delete(key)
  }
}

export async function shelvedClip(mark: string): Promise<Clip | undefined> {
  const held = (await readSlot(clipKey)) as Readonly<Record<"mark" | "deck" | "roots" | "fold", unknown>> | null
  if (held === null || held.mark !== mark || typeof held.deck !== "string" || !Array.isArray(held.roots))
    return undefined
  const view = readFold(held.fold)
  if (view === undefined) return undefined
  const roots = held.roots.map(readNodeId).filter((id): id is NodeId => id !== undefined && view.nodes.has(id))
  return roots.length === 0 ? undefined : { view, roots, deck: held.deck }
}
