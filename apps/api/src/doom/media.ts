import { createHash } from "node:crypto"
import { type DeckId, type StoredPicture, type WireRefusal, readStoredPicture, storedPicture } from "@airdesign/catalog"
import { type PixelSize, limits, mediaAlpha, mediaSize, mediaTypeOf } from "@airdesign/doom"

import { filmsFolder, type OriginalStore } from "../platform/original-store.js"
import { type Sql, withLock } from "../platform/pool.js"
import { quietly } from "../signals/truth-tally.js"
import { anonymousLane } from "../platform/fair-queue.js"
import { busy, sizeSvg, spent } from "../platform/svg-draw.js"
import { accountStoredSql } from "./account-room.js"
import { type ViewSize, drawingBytes, drawingRoom, drawingsOf, keepDrawings, plainOf, viewOf } from "./picture-view.js"
import { type Original, shownOf } from "./photo-copy.js"
import { canEditDeck, editorSql } from "./deck-access.js"
import { pictureReader } from "./picture-reader.js"

export { accountStoredSql } from "./account-room.js"
export { type ViewSize, drawingRoom, viewKeys, viewSides } from "./picture-view.js"

type MediaRow = { readonly key: string; readonly bytes: number }
type HeldRow = MediaRow & { readonly account: string | null; readonly fits: boolean; readonly film: boolean }

const refused = (refusal: WireRefusal) => ({ ok: false as const, refusal })

const insertSql = `
with live as (
  select id from deck.doom where id = $1 and ${editorSql("id", "$2")} for share
), held as (
  select coalesce(sum(bytes), 0) as total from deck.media where deck = $1 and film is null
), account as (
  select ${accountStoredSql("$2")} as total
), inserted as (
  insert into deck.media (key, deck, sha256, bytes, account, view_bytes)
  select $3::text, live.id, $4::text, $5::integer, $2::text, $8::bigint from live, held, account
  where held.total + $5::integer < $6::bigint and account.total + $5::integer + $8::bigint + $9::bigint <= $7::float8
  on conflict (deck, sha256) do nothing
  returning key, bytes
), unqueued as (
  delete from deck.original_delete where key in (select key from inserted)
)
select key, bytes from inserted`

const heldSql =
  "select key, bytes, account, fits, film is not null as film from deck.media where deck = $1 and sha256 = $2"

const chargeSql = `
update deck.media drawn set view_bytes = greatest(drawn.view_bytes + $2, 0)
where drawn.key = $1 and ($2 <= 0 or not drawn.fits
  or (drawn.account is not null and ${accountStoredSql("drawn.account")} + $2 <= $3::float8))
returning drawn.key`

const claimSql = "update deck.media set claims = claims + 1 where deck = $1 and sha256 = $2 returning key, bytes"

async function unowned(db: Sql, deck: DeckId, email: string) {
  return (await canEditDeck(db, email, deck)) ? undefined : refused("owner")
}

type Asked = { readonly deck: DeckId; readonly sha256: StoredPicture }

async function unreadable(db: Sql, { deck, sha256 }: Asked, email: string) {
  const reads = await pictureReader(db, deck, email)
  if (reads === undefined) return refused("owner")
  return reads(sha256) ? undefined : refused("missing")
}

export const digestOf = (bytes: Uint8Array): StoredPicture =>
  storedPicture(createHash("sha256").update(bytes).digest("hex"))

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

export function filmKey(deck: DeckId, sha256: StoredPicture, by: string): string {
  return `${filmsFolder}${deck}/${by}/${sha256}`
}

async function held(db: Sql, deck: DeckId, sha256: StoredPicture): Promise<HeldRow | undefined> {
  return (await db.query<HeldRow>(heldSql, [deck, sha256])).rows[0]
}

async function heldPicture(db: Sql, deck: DeckId, sha256: StoredPicture): Promise<HeldRow | undefined> {
  const row = await held(db, deck, sha256)
  return row?.film === true ? undefined : row
}

export type Sent = Uint8Array | { readonly url: string } | undefined | typeof busy

type Placed = {
  readonly deck: DeckId
  readonly bytes: number
  readonly sha256: StoredPicture
  readonly drawn?: boolean
}

export const drawnRoom = 0.5

type Priced = { readonly views: number; readonly room: number }

async function placedMedia(
  db: Sql,
  parsed: Placed,
  email: string,
  stores: number,
  priced: Priced,
): Promise<{ readonly ok: true; readonly row: MediaRow; readonly fresh: boolean } | ReturnType<typeof refused>> {
  const missing = await unowned(db, parsed.deck, email)
  if (missing !== undefined) return missing
  if (parsed.bytes < 1 || parsed.bytes >= limits.media) return refused("limit")
  const key = mediaKey(email, parsed.deck, parsed.sha256)
  const share = parsed.drawn === true ? drawnRoom : 1
  const inserted = await withLock(db, `media:${parsed.deck}`, (client) =>
    client.query<MediaRow>(insertSql, [
      parsed.deck,
      email,
      key,
      parsed.sha256,
      parsed.bytes,
      limits.bytes * share,
      stores,
      priced.views,
      priced.room,
    ]),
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
  const placed = await placedMedia(db, parsed, email, stores, { views: 0, room: drawingRoom(stores) })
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
  drawn = false,
): Promise<
  { readonly ok: true; readonly sha256: StoredPicture; readonly fresh: boolean } | ReturnType<typeof refused>
> {
  if (store === undefined) return refused("storage")
  const missing = await unowned(db, deck, email)
  if (missing !== undefined) return missing
  const sha256 = digestOf(bytes)
  const views = (await held(db, deck, sha256)) === undefined ? await drawingsOf(email, bytes) : new Map()
  if (views === busy || views === spent) return refused("busy")
  if (views === "type") return refused("size")
  const priced = { views: drawingBytes(views), room: 0 }
  const placed = await placedMedia(db, { deck, bytes: bytes.byteLength, sha256, drawn }, email, stores, priced)
  if (!placed.ok) return placed
  if (await freed(store, placed.row.key, sha256)) await store.write(placed.row.key, bytes)
  if (placed.fresh) await keepDrawings(store, placed.row.key, views)
  return { ok: true, sha256, fresh: placed.fresh }
}

const dropSql = `
with dropped as (
  delete from deck.media picture where deck = $1 and sha256 = any($2::text[]) and claims = 1 and not exists (
    select 1 from deck.media_edit edit join deck.media baked on baked.deck = edit.deck and baked.sha256 = edit.sha256
    where edit.deck = $1 and edit.original = picture.sha256
      and not (edit.sha256 = any($2::text[]) and baked.claims = 1)
  ) returning key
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

async function pictureIn(
  db: Sql,
  deck: DeckId,
  row: HeldRow | undefined,
  sha256: StoredPicture,
  store: OriginalStore | undefined,
  stores: number,
  size: ViewSize = "full",
  asked?: string,
  room?: PixelSize,
): Promise<Uint8Array | undefined | typeof busy> {
  if (row === undefined || store === undefined) return undefined
  const viewing = { key: row.key, store, lane: row.account ?? anonymousLane }
  const original: Original = {
    read: async () => namedBytes(await store.read(row.key), sha256, store),
    show: async (stored) =>
      (await plainOf(stored, viewing, room)) ??
      viewOf(stored, {
        ...viewing,
        size: asked === "card" ? "card" : size,
        fresh: row.fits,
        charge: async (bytes) => (await db.query(chargeSql, [row.key, bytes, stores])).rows.length > 0,
      }),
  }
  return shownOf(original, asked === "card" ? "small" : asked, {
    ...viewing,
    bytes: row.bytes,
    held: async () => (await held(db, deck, sha256)) !== undefined,
  })
}

export async function storedMedia(
  db: Sql,
  deck: DeckId,
  sha256: StoredPicture,
  store: OriginalStore | undefined,
  stores: number,
  size: ViewSize = "full",
  asked?: string,
  room?: PixelSize,
): Promise<Uint8Array | undefined | typeof busy> {
  return pictureIn(db, deck, await heldPicture(db, deck, sha256), sha256, store, stores, size, asked, room)
}

export async function sentMedia(
  db: Sql,
  deck: DeckId,
  sha256: StoredPicture,
  store: OriginalStore | undefined,
  stores: number,
  size?: "card",
): Promise<Sent> {
  const row = await held(db, deck, sha256)
  if (row?.film === true) return size === "card" ? undefined : store?.download(row.key)
  const sent = await pictureIn(db, deck, row, sha256, store, stores, "full", size)
  return size === "card" && sent !== busy && sent?.byteLength === row?.bytes ? undefined : sent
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
  const row = await heldPicture(db, deck, sha256)
  if (row === undefined || store === undefined) return undefined
  const known = pixelSizes.get(row.key)
  if (known !== undefined) return known
  const bytes = namedBytes(await store.read(row.key), sha256, store)
  if (bytes === undefined) return undefined
  const vector = mediaTypeOf(bytes) === "image/svg+xml"
  const measured = vector ? await sizeSvg(row.account ?? anonymousLane, bytes) : mediaSize(bytes)
  if (measured === busy) return undefined
  const found = measured === null || measured === undefined || "refusal" in measured ? null : measured
  const size =
    found === null ? null : { width: found.width, height: found.height, alpha: vector || mediaAlpha(bytes), vector }
  pixelSizes.set(row.key, size)
  if (pixelSizes.size > pixelSizesKept) pixelSizes.delete(pixelSizes.keys().next().value!)
  return size
}

export async function heldBytes(
  db: Sql,
  deck: DeckId,
  sha256s: readonly string[],
  store: OriginalStore | undefined,
): Promise<ReadonlyMap<string, Uint8Array>> {
  const found = new Map<string, Uint8Array>()
  if (store === undefined) return found
  for (const sha256 of sha256s.flatMap((each) => readStoredPicture(each) ?? [])) {
    const row = await heldPicture(db, deck, sha256)
    const bytes = row === undefined ? undefined : namedBytes(await store.read(row.key), sha256, store)
    if (bytes !== undefined) found.set(sha256, bytes)
  }
  return found
}

export async function downloadMedia(
  db: Sql,
  parsed: Asked,
  email: string,
  store: OriginalStore | undefined,
): Promise<unknown> {
  const missing = await unreadable(db, parsed, email)
  if (missing !== undefined) return missing
  if (store === undefined) return refused("storage")
  const row = await held(db, parsed.deck, parsed.sha256)
  if (row === undefined || (await store.size(row.key)) !== row.bytes) return refused("missing")
  return { ok: true, ...(await store.download(row.key)), bytes: row.bytes, sha256: parsed.sha256 }
}

export async function mediaView(
  db: Sql,
  parsed: Asked,
  email: string,
  store: OriginalStore | undefined,
  stores: number,
  asked?: string,
): Promise<Uint8Array | undefined | typeof busy> {
  if ((await unreadable(db, parsed, email)) !== undefined) return undefined
  return storedMedia(db, parsed.deck, parsed.sha256, store, stores, "full", asked)
}

export async function mediaBytes(
  db: Sql,
  parsed: Asked,
  email: string,
  store: OriginalStore | undefined,
  stores: number,
): Promise<unknown> {
  const missing = await unreadable(db, parsed, email)
  if (missing !== undefined) return missing
  if (store === undefined) return refused("storage")
  const bytes = await storedMedia(db, parsed.deck, parsed.sha256, store, stores)
  if (bytes === busy) return refused("busy")
  if (bytes === undefined) return refused("missing")
  return { ok: true, deck: parsed.deck, sha256: parsed.sha256, data: Buffer.from(bytes).toString("base64") }
}
