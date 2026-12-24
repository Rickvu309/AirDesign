import * as doom from "@airdesign/doom"

import type { DeckHost, Opened } from "./deck-host.js"

export async function storedPictures(
  host: Pick<DeckHost, "models">,
  { deck, fold }: Pick<Opened, "deck" | "fold">,
  writes: readonly doom.Write[],
): Promise<readonly doom.Write[]> {
  const { models } = host
  if (models === undefined) return writes
  const stored = new Map<string, string>()
  for (const [asset, bytes] of doom.embeddedPictures(writes)) {
    const sha256 = await models.keep(deck, bytes).catch(() => undefined)
    if (sha256 !== undefined) stored.set(asset, sha256)
  }
  return doom.withStoredPictures(fold, writes, stored)
}
