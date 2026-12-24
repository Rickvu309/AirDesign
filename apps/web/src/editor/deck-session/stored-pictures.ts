import * as doom from "@airdesign/doom"
import { placeMedia } from "@airdesign/live"
import { shareDrawn } from "@/editing/use-asset-urls"
import { sha256 } from "./sha256"

const uploadWait = 8_000
const stored = new Map<string, Set<string>>()

const storedIn = (deck: string) => stored.get(deck) ?? stored.set(deck, new Set()).get(deck)!

export async function storePictures(deck: string, writes: readonly doom.Write[]): Promise<void> {
  for (const bytes of doom.embeddedPictures(writes).values()) {
    if (storedIn(deck).has(sha256(bytes))) continue
    try {
      const asset = await placeMedia(deck, bytes, AbortSignal.timeout(uploadWait))
      if (asset === undefined) continue
      shareDrawn(asset, bytes)
      storedIn(deck).add(asset)
    } catch {
      continue
    }
  }
}

export function storedWrites(deck: string, view: doom.Doom, writes: readonly doom.Write[]): readonly doom.Write[] {
  const embedded = doom.embeddedPictures(writes)
  if (embedded.size === 0) return writes
  const held = storedIn(deck)
  const shown = doom.imageAssets(view)
  const names = [...embedded].flatMap(([asset, bytes]) => {
    const name = sha256(bytes)
    return held.has(name) || shown.has(name) ? [[asset, name] as const] : []
  })
  return doom.withStoredPictures(view, writes, new Map(names))
}
