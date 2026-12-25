import { type DeckId, type StoredPicture, readStoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { storedPixelSize } from "./media.js"
import { viewSides } from "./picture-view.js"
import { templateMediaBytes } from "./template-media.js"

type Pixels = (sha256: StoredPicture) => Promise<doom.PixelSize | null | undefined>

const card = viewSides.card

function shownPixels(size: doom.PixelSize, vector: boolean): number {
  const scale = vector ? card / Math.max(size.width, size.height) : 1
  return Math.round(size.width * scale) * Math.round(size.height * scale)
}

async function overShown(first: doom.Doom, pixels: Pixels): Promise<boolean> {
  let total = 0
  for (const sha256 of [...doom.imageAssets(first)].flatMap((asset) => readStoredPicture(asset) ?? [])) {
    const size = await pixels(sha256)
    if (size === null || size === undefined) continue
    total += shownPixels(size, "vector" in size && size.vector === true)
    if (total > doom.limits.pixels) return true
  }
  return false
}

const previewSql = "select preview_fold from deck.template where id = $1 and owner = $2"

export async function shownTooLarge(
  db: Sql,
  template: string,
  email: string,
  store: OriginalStore | undefined,
  stores: number,
) {
  const held = (await db.query<{ preview_fold: unknown }>(previewSql, [template, email])).rows[0]
  const first = held?.preview_fold === null || held === undefined ? undefined : doom.readFold(held.preview_fold)
  if (first === undefined) return false
  return overShown(first, async (sha256) => {
    const bytes = await templateMediaBytes(db, { template, sha256 }, email, store, stores, "card")
    if (bytes === undefined || bytes === "busy" || "url" in bytes) return undefined
    return doom.mediaTypeOf(bytes) === "image/svg+xml" ? { width: card, height: card } : doom.mediaSize(bytes)
  })
}

export const firstTooLarge = (db: Sql, deck: DeckId, first: doom.Doom, store: OriginalStore | undefined) =>
  overShown(first, (sha256) => storedPixelSize(db, deck, sha256, store))
