import * as doom from "@airdesign/doom"
import { keepStoredMesh, waitingMeshesOf } from "@airdesign/taste"

import type { DeckHost, Opened } from "./deck-host.js"

export async function loadModels(host: DeckHost, { deck, fold }: Opened): Promise<void> {
  if (host.models === undefined) return
  const waiting = new Set<string>()
  for (const node of fold.nodes.values()) {
    const origin = doom.propOf(node, "origin")
    if (origin?.block === "figure") for (const sha256 of waitingMeshesOf(origin.props)) waiting.add(sha256)
  }
  if (waiting.size === 0) return
  const found = await host.models.read(deck, [...waiting]).catch(() => new Map<string, Uint8Array>())
  for (const [sha256, bytes] of found) keepStoredMesh(sha256, bytes)
}
