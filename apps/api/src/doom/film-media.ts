import { createHash, randomBytes } from "node:crypto"
import type { DeckId, StoredPicture, WireRefusal } from "@airdesign/catalog"
import { type FilmFault, type FilmFile, filmFileLimits, readFilmFile } from "@airdesign/doom"

import { filmsFolder, type OriginalStore, originalLifetime } from "../platform/original-store.js"
import { type Sql, withLock } from "../platform/pool.js"
import { accountStoredSql } from "./account-room.js"
import { canEditDeck, editorSql } from "./deck-access.js"
import { mediaOf } from "./deck-clone.js"
import { filmKey } from "./media.js"
import { pictureReader } from "./picture-reader.js"

const refused = (refusal: WireRefusal) => ({ ok: false as const, refusal })

export const filmRoom = { deck: 1_000_000_000, waiting: 20, waits: "90 minutes" } as const

type Asked = { readonly deck: DeckId; readonly sha256: StoredPicture }
type Row = { readonly key: string; readonly film: FilmFile | null }

const productSql = "select product from deck.doom where id = $1"
const heldSql = "select key, film from deck.media where deck = $1 and sha256 = $2"
const roomSql = `select coalesce(sum(bytes), 0) + $3::bigint <= $4::bigint
    and ${accountStoredSql("$2")} + $3::bigint <= $5::float8 as fits
  from deck.media where deck = $1 and film is not null`
const arrivingKeySql = `
select key from deck.original_delete
where owner = $1 and arriving and starts_with(key, $2) and right(key, 64) = $3
order by expires desc limit 1`
const waitSql = `
insert into deck.original_delete (key, owner, expires, arriving)
select $1, $2, now() + $3::interval, true
where (
  select count(*) from deck.original_delete
  where owner = $2 and key <> $1 and arriving and expires > now()
) < $4
on conflict (key) do update
set expires = greatest(deck.original_delete.expires, excluded.expires), arriving = true
returning key`
const arrivingSql = "select 1 from deck.original_delete where key = $1 and arriving for update"
const failedSql = `
update deck.original_delete
set arriving = false, expires = least(expires, now() + $2 * interval '1 millisecond') where key = $1`
const keepSql = `
with live as (
  select id from deck.doom where id = $2 and ${editorSql("id", "$5")} for share
), waiting as (
  delete from deck.original_delete queued using live
  where queued.key = $1 and queued.arriving and queued.expires > now() returning queued.key
)
insert into deck.media (key, deck, sha256, bytes, account, film)
select key, $2, $3, $4, $5, $6::jsonb from waiting
returning key`

async function closed(db: Sql, deck: DeckId, email: string) {
  if (!(await canEditDeck(db, email, deck))) return refused("owner")
  const found = (await db.query<{ product: string }>(productSql, [deck])).rows[0]
  return found?.product === "motion" ? undefined : refused("deck")
}

async function heldFile(db: Sql, { deck, sha256 }: Asked) {
  const row = (await db.query<Row>(heldSql, [deck, sha256])).rows[0]
  if (row === undefined) return undefined
  return row.film === null ? refused("present") : { ok: true as const, file: row.film }
}

async function storedFile(db: Sql, asked: Asked, store: OriginalStore) {
  if ((await heldFile(db, asked)) === undefined) return undefined
  return withLock(db, `films:${asked.deck}`, async (client) => {
    const row = (await client.query<Row>(heldSql, [asked.deck, asked.sha256])).rows[0]
    if (row !== undefined && row.film !== null && (await store.size(row.key)) === undefined)
      await client.query("delete from deck.media where key = $1", [row.key])
    return heldFile(client, asked)
  })
}

async function fits(db: Sql, deck: DeckId, email: string, bytes: number, stores: number): Promise<boolean> {
  const { rows } = await db.query<{ fits: boolean }>(roomSql, [deck, email, bytes, filmRoom.deck, stores])
  return rows[0]?.fits === true
}

async function arrivingKey(db: Sql, { deck, sha256 }: Asked, email: string): Promise<string | undefined> {
  return (await db.query<{ key: string }>(arrivingKeySql, [email, `${filmsFolder}${deck}/`, sha256])).rows[0]?.key
}

async function expected(db: Sql, asked: Asked, email: string): Promise<string | undefined> {
  return withLock(db, `films:${email}`, async (client) => {
    const key =
      (await arrivingKey(client, asked, email)) ?? filmKey(asked.deck, asked.sha256, randomBytes(16).toString("hex"))
    const waits = await client.query(waitSql, [key, email, filmRoom.waits, filmRoom.waiting])
    return waits.rows.length > 0 ? key : undefined
  })
}

export async function uploadFilmFile(
  db: Sql,
  asked: Asked & { readonly bytes: number },
  email: string,
  store: OriginalStore | undefined,
  stores: number,
) {
  const shut = await closed(db, asked.deck, email)
  if (shut !== undefined) return shut
  if (store === undefined) return refused("storage")
  const held = await storedFile(db, asked, store)
  if (held !== undefined) return held
  if (asked.bytes < 1 || asked.bytes > filmFileLimits.video) return refused("size")
  if (!(await fits(db, asked.deck, email, asked.bytes, stores))) return refused("limit")
  const key = await expected(db, asked, email)
  if (key === undefined) return refused("waiting")
  return { ok: true as const, ...(await store.upload(key, asked.bytes)) }
}

const partBytes = 8_000_000

async function* partsOf(store: OriginalStore, key: string, size: number): AsyncGenerator<Uint8Array> {
  for (let at = 0; at < size; at += partBytes) yield await store.part(key, at, Math.min(partBytes, size - at))
}

export async function filmBytes(
  db: Sql,
  { deck, sha256 }: Asked,
  store: OriginalStore,
): Promise<(() => AsyncGenerator<Uint8Array>) | undefined> {
  const row = (await db.query<Row>(heldSql, [deck, sha256])).rows[0]
  const size = row?.film?.kind === "video" ? await store.size(row.key) : undefined
  return row === undefined || size === undefined ? undefined : () => partsOf(store, row.key, size)
}

async function namedAs(store: OriginalStore, key: string, size: number, sha256: StoredPicture): Promise<boolean> {
  const digest = createHash("sha256")
  for await (const part of partsOf(store, key, size)) digest.update(part)
  return digest.digest("hex") === sha256
}

async function checked(store: OriginalStore, key: string, size: number, sha256: StoredPicture) {
  const file = await readFilmFile(size, (at, bytes) => store.part(key, at, bytes))
  if (typeof file === "string") return file
  return (await namedAs(store, key, size, sha256)) ? file : "type"
}

export async function keepFilmFile(
  db: Sql,
  asked: Asked,
  email: string,
  store: OriginalStore | undefined,
  stores: number,
) {
  const shut = await closed(db, asked.deck, email)
  if (shut !== undefined) return shut
  if (store === undefined) return refused("storage")
  const key = await arrivingKey(db, asked, email)
  const held = await heldFile(db, asked)
  if (held !== undefined) return held
  const size = key === undefined ? undefined : await store.size(key)
  if (key === undefined || size === undefined) return refused("missing")
  const file = await checked(store, key, size, asked.sha256)
  return landed(db, asked, key, email, store, stores, size, file)
}

function landed(
  db: Sql,
  asked: Asked,
  key: string,
  email: string,
  store: OriginalStore,
  stores: number,
  size: number,
  file: FilmFile | FilmFault,
) {
  return withLock(db, `films:${asked.deck}`, async (client) => {
    const already = await heldFile(client, asked)
    if (already !== undefined) return already
    if (typeof file === "string") {
      await client.query(failedSql, [key, originalLifetime])
      await store.delete(key)
      return refused(file)
    }
    const shutNow = await closed(client, asked.deck, email)
    if (shutNow !== undefined) return shutNow
    if (!(await fits(client, asked.deck, email, size, stores))) return refused("limit")
    const arriving = await client.query(arrivingSql, [key])
    if (arriving.rows.length === 0 || (await store.size(key)) === undefined) return refused("missing")
    const kept = await client.query(keepSql, [key, asked.deck, asked.sha256, size, email, JSON.stringify(file)])
    return kept.rows.length === 0 ? refused("missing") : { ok: true as const, file }
  })
}

export async function bringFilmFiles(
  db: Sql,
  { deck, from, sha256s }: { readonly deck: DeckId; readonly from: DeckId; readonly sha256s: readonly StoredPicture[] },
  email: string,
  store: OriginalStore | undefined,
  stores: number,
) {
  const shut = await closed(db, deck, email)
  if (shut !== undefined) return shut
  if (store === undefined) return refused("storage")
  const reads = await pictureReader(db, from, email)
  if (reads === undefined) return refused("owner")
  const files = (await mediaOf(db, from)(sha256s.filter(reads))).filter(({ film }) => film !== null)
  const here = new Set((await mediaOf(db, deck)(files.map(({ sha256 }) => sha256))).map(({ sha256 }) => sha256))
  const wanted = files.filter(({ sha256 }) => !here.has(sha256))
  const bytes = wanted.reduce((sum, file) => sum + file.bytes, 0)
  if (wanted.length > 0 && !(await fits(db, deck, email, bytes, stores))) return refused("limit")
  for (const file of wanted) {
    const asked = { deck, sha256: file.sha256 }
    const key = await expected(db, asked, email)
    if (key === undefined) return refused("waiting")
    if (!(await store.copy(file.key, key))) return refused("missing")
    const kept = await landed(db, asked, key, email, store, stores, file.bytes, file.film as FilmFile)
    if (!kept.ok) return kept
  }
  return { ok: true as const, files: files.map(({ sha256 }) => sha256) }
}
