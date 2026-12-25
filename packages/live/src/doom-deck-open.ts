import { readDeckId } from "@airdesign/catalog"
import type { DoomOptions, Opened } from "./doom-deck-types.js"
import { connected } from "./doom-deck.js"
import type { DoomRemote } from "./doom-remote.js"
import { deviceStorage } from "./doom-storage.js"
import { openAsk } from "./open-ask.js"

export async function createDoomDeck(remote: DoomRemote, deck: string, options: DoomOptions = {}): Promise<Opened> {
  return start(remote, deck, "create", options)
}

export async function openDoomDeck(remote: DoomRemote, deck: string, options: DoomOptions = {}): Promise<Opened> {
  return start(remote, deck, "open", options)
}

async function start(remote: DoomRemote, raw: string, how: "create" | "open", options: DoomOptions): Promise<Opened> {
  const id = readDeckId(raw)
  if (!id.ok) return { ok: false, refusal: "deck" }
  const storage = options.storage ?? deviceStorage(id.deck, options.now)
  const kept = await storage.read().catch(() => undefined)
  if (how === "open" && kept?.fold !== undefined)
    return {
      ok: true,
      deck: connected(
        remote,
        id.deck,
        kept.fold,
        kept.queue,
        storage,
        options,
        kept.role ?? (kept.queue.length > 0 ? "can-edit" : undefined),
      ),
    }
  const opened = (options.now ?? Date.now)()
  const answer =
    how === "open"
      ? await remote.open({ deck: id.deck, ...openAsk(kept?.queue ?? []) })
      : await remote.create({
          deck: id.deck,
          ...(options.source === undefined ? {} : { source: options.source }),
          ...options.start,
        })
  if (!answer.ok && answer.refusal === "deck") await storage.drop().catch(() => undefined)
  if (!answer.ok) return answer.refusal === "edit" ? { ok: false, refusal: "payload" } : answer
  const queue = kept?.queue ?? []
  const role = answer.role ?? (how === "create" ? "owner" : undefined)
  await storage.write({ fold: answer.fold, queue, ...(role === undefined ? {} : { role }) }).catch(() => undefined)
  return { ok: true, deck: connected(remote, id.deck, answer.fold, queue, storage, options, role, opened) }
}
