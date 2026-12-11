import { createHash } from "node:crypto"
import { type DeckId, type StoredPicture, type WireRefusal, storedPicture } from "@airdesign/catalog"
import { type PixelSize, cleanedMedia, limits, mediaAlpha, mediaSize, mediaTypeOf } from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import { type Sql, withLock } from "../platform/pool.js"
import { quietly } from "../signals/truth-tally.js"
import { accountStoredSql } from "./account-room.js"
import { canEditDeck, deckRole, editorSql } from "./deck-access.js"

type MediaRow = { readonly key: string; readonly bytes: number }

const refused = (refusal: WireRefusal) => ({ ok: false as const, refusal })

const insertSql = `
with live as (
  select id from deck.doom where id = $1 and ${editorSql("id", "$2")} for share
), held as (
  select coalesce(sum(bytes), 0) as total from deck.media where deck = $1
), account as (
  select ${accountStoredSql("$2")} as total
), inserted as (
  insert into deck.media (key, deck, sha256, bytes, account)
  select $3::text, live.id, $4::text, $5::integer, $2::text from live, held, account
  where held.total + $5::integer < $6::bigint and account.total + $5::integer <= $7::float8
  on conflict (deck, sha256) do nothing
  returning key, bytes
), unqueued as (
  delete from deck.original_delete where key in (select key from inserted)
)
select key, bytes from inserted`

const heldSql = "select key, bytes from deck.media where deck = $1 and sha256 = $2"

const claimSql = "update deck.media set claims = claims + 1 where deck = $1 and sha256 = $2 returning key, bytes"

async function unowned(db: Sql, deck: DeckId, email: string) {
  return (await canEditDeck(db, email, deck)) ? undefined : refused("owner")
}

async function unreadable(db: Sql, deck: DeckId, email: string) {
  return (await deckRole(db, deck, email)) === undefined ? refused("owner") : undefined
}

const digestOf = (bytes: Uint8Array): StoredPicture => storedPicture(createHash("sha256").update(bytes).digest("hex"))

export function namedBytes(
  bytes: Uint8Array | undefined,
  sha256: StoredPicture,
  read?: OriginalStore,
): Uint8Array | undefined {
  if (bytes === undefined) return undefined
  if (digestOf(bytes) === sha256) return bytes
  const counter = read?.misnamed
  if (counter !== undefined)
    quietly(
      () => counter(),
      () => counter(true),
    )
  return undefined
}

async function freed(store: OriginalStore, key: string, sha256: StoredPicture): Promise<boolean> {
  const stored = await store.read(key)
  if (stored === undefined || namedBytes(stored, sha256) !== undefined) return stored === undefined
  await store.delete(key)
  return true
}

export function mediaKey(email: string, deck: DeckId, sha256: StoredPicture): string {
  return `media/${createHash("sha256").update(email).digest("hex")}/${deck}/${sha256}`
}

async function held(db: Sql, deck: DeckId, sha256: StoredPicture): Promise<MediaRow | undefined> {
  return (await db.query<MediaRow>(heldSql, [deck, sha256])).rows[0]
}

type Placed = { readonly deck: DeckId; readonly bytes: number; readonly sha256: StoredPicture }

async function placedMedia(
  db: Sql,
  parsed: Placed,
  email: string,
  stores: number,
): Promise<{ readonly ok: true; readonly row: MediaRow; readonly fresh: boolean } | ReturnType<typeof refused>> {
  const missing = await unowned(db, parsed.deck, email)
  if (missing !== undefined) return missing
  if (parsed.bytes < 1 || parsed.bytes >= limits.media) return refused("limit")
  const key = mediaKey(email, parsed.deck, parsed.sha256)
  const inserted = await withLock(db, `media:${parsed.deck}`, (client) =>
    client.query<MediaRow>(insertSql, [parsed.deck, email, key, parsed.sha256, parsed.bytes, limits.bytes, stores]),
  )
  const fresh = inserted.rows[0]
  const row = fresh ?? (await db.query<MediaRow>(claimSql, [parsed.deck, parsed.sha256])).rows[0]
  if (row === undefined) return (await unowned(db, parsed.deck, email)) ?? refused("limit")
  return row.bytes === parsed.bytes ? { ok: true, row, fresh: fresh !== undefined } : refused("present")
}

export async function uploadMedia(
  db: Sql,
  parsed: Placed,
  email: string,
  store: OriginalStore | undefined,
  stores = Number.POSITIVE_INFINITY,
): Promise<unknown> {
  if (store === undefined) return (await unowned(db, parsed.deck, email)) ?? refused("storage")
  const placed = await placedMedia(db, parsed, email, stores)
  if (!placed.ok) return placed
  if (!placed.fresh) await freed(store, placed.row.key, parsed.sha256)
  return { ok: true, ...(await store.upload(placed.row.key, placed.row.bytes)) }
}

export async function keepMedia(
  db: Sql,
  deck: DeckId,
  bytes: Uint8Array,
  email: string,
  store: OriginalStore | undefined,
  stores = Number.POSITIVE_INFINITY,
): Promise<
  { readonly ok: true; readonly sha256: StoredPicture; readonly fresh: boolean } | ReturnType<typeof refused>
> {
  if (store === undefined) return refused("storage")
  const sha256 = digestOf(bytes)
  const placed = await placedMedia(db, { deck, bytes: bytes.byteLength, sha256 }, email, stores)
  if (!placed.ok) return placed
  if (await freed(store, placed.row.key, sha256)) await store.write(placed.row.key, bytes)
  return { ok: true, sha256, fresh: placed.fresh }
}

const dropSql = `
with dropped as (
  delete from deck.media where deck = $1 and sha256 = any($2::text[]) and claims = 1 returning key
)
insert into deck.original_delete (key, owner, expires)
select key, $3, now() from dropped
on conflict (key) do nothing`

export async function dropMedia(
  db: Sql,
  deck: DeckId,
  sha256s: readonly StoredPicture[],
  email: string,
): Promise<void> {
  if (sha256s.length > 0) await db.query(dropSql, [deck, sha256s, email])
}

export const shownMedia = (stored: Uint8Array | undefined): Uint8Array | undefined =>
  stored === undefined ? undefined : (cleanedMedia(stored)?.bytes ?? undefined)

export async function storedMedia(
  db: Sql,
  deck: DeckId,
  sha256: StoredPicture,
  store: OriginalStore | undefined,
): Promise<Uint8Array | undefined> {
  const row = await held(db, deck, sha256)
  return shownMedia(
    row === undefined || store === undefined ? undefined : namedBytes(await store.read(row.key), sha256, store),
  )
}

type StoredSize = PixelSize & { readonly alpha: boolean; readonly vector: boolean }

const pixelSizes = new Map<string, StoredSize | null>()
const pixelSizesKept = 10_000

export async function storedPixelSize(
  db: Sql,
  deck: DeckId,
  sha256: StoredPicture,
  store: OriginalStore | undefined,
): Promise<StoredSize | null | undefined> {
  const row = await held(db, deck, sha256)
  if (row === undefined || store === undefined) return undefined
  const known = pixelSizes.get(row.key)
  if (known !== undefined) return known
  const bytes = namedBytes(await store.read(row.key), sha256, store)
  if (bytes === undefined) return undefined
  const found = mediaSize(bytes)
  const size =
    found === null ? null : { ...found, alpha: mediaAlpha(bytes), vector: mediaTypeOf(bytes) === "image/svg+xml" }
  pixelSizes.set(row.key, size)
  if (pixelSizes.size > pixelSizesKept) pixelSizes.delete(pixelSizes.keys().next().value!)
  return size
}

export async function downloadMedia(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly sha256: StoredPicture },
  email: string,
  store: OriginalStore | undefined,
): Promise<unknown> {
  const missing = await unreadable(db, parsed.deck, email)
  if (missing !== undefined) return missing
  if (store === undefined) return refused("storage")
  const row = await held(db, parsed.deck, parsed.sha256)
  if (row === undefined || (await store.size(row.key)) !== row.bytes) return refused("missing")
  return { ok: true, ...(await store.download(row.key)), bytes: row.bytes, sha256: parsed.sha256 }
}

export async function mediaBytes(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly sha256: StoredPicture },
  email: string,
  store: OriginalStore | undefined,
): Promise<unknown> {
  const missing = await unreadable(db, parsed.deck, email)
  if (missing !== undefined) return missing
  if (store === undefined) return refused("storage")
  const bytes = await storedMedia(db, parsed.deck, parsed.sha256, store)
  if (bytes === undefined) return refused("missing")
  return { ok: true, deck: parsed.deck, sha256: parsed.sha256, data: Buffer.from(bytes).toString("base64") }
}
