import { type DeckId, readStoredPicture, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { chargedSql } from "./account-room.js"
import { nodeRows, writeNodesSql } from "./doom-rows.js"
import { deckMedia } from "./deck-media.js"
import { digestOf, filmKey, mediaKey } from "./media.js"
import { viewKeys } from "./picture-view.js"

const cloneSql = `
with inserted as (
  insert into deck.doom (id, owner, name, rev, runs, elements, slides, stored, product, copied_from)
  values ($1, $2, $3, 1, '{}'::jsonb, $4, $5, octet_length($7::jsonb::text), $12, $13)
  on conflict (id) do nothing
  returning id, rev
),
logged as (
  insert into deck.doom_edit (deck, rev, once, edit) select id, rev, $6, $7::jsonb from inserted returning deck, rev
),
landed as (select id from inserted),
written as (${writeNodesSql.replace("$NODES", "$8")}),
${chargedSql("inserted", "$2", "octet_length($7::jsonb::text)")},
copied as (
  insert into deck.media (key, deck, sha256, bytes, account, view_bytes, film)
  select m.key, landed.id, m.sha256, m.bytes, $2, m.views, m.film
  from landed, jsonb_to_recordset($9::jsonb) as m(key text, sha256 text, bytes integer, views bigint, film jsonb)
),
used as (
  update deck.template set use_count = use_count + 1 where id = $10 and exists (select 1 from inserted)
),
made as (
  insert into deck.template (id, deck, owner, author_name, author_handle, name, tags, slide_count, slide_outline, product)
  select m.id, landed.id, $2, m.author_name, m.author_handle, m.name, m.tags, m.slide_count, m.slide_outline, $12
  from landed, jsonb_to_record($11::jsonb) as m(
    id text, author_name text, author_handle text, name text, tags text[], slide_count integer, slide_outline jsonb
  )
  where $11::jsonb is not null
)
select id from inserted`

const queueSql = `
insert into deck.original_delete (key, owner, expires)
select dropped.key, $2, now() from unnest($1::text[]) as dropped(key)
where not exists (select 1 from deck.media held where held.key = dropped.key)
  and not exists (select 1 from deck.template_media kept where kept.key = dropped.key)
on conflict (key) do nothing`

const unqueueSql = `
delete from deck.original_delete where key in (
  select key from deck.original_delete where key = any($1::text[]) order by key for update
)`

const copiesTogether = 8

export type Held = {
  readonly key: string
  readonly sha256: StoredPicture
  readonly bytes: number
  readonly film?: unknown
}
type Copied = Held & { readonly views: number }
type Refused = { readonly ok: false; readonly refusal: "payload" | "storage" | "present" | "missing" | "limit" }

const deckMediaSql = "select sha256, key, bytes, film from deck.media where deck = $1 and sha256 = any($2::text[])"

export const mediaOf =
  (db: Sql, deck: DeckId) =>
  async (assets: readonly StoredPicture[]): Promise<readonly Held[]> =>
    (await db.query<Held>(deckMediaSql, [deck, assets])).rows

type CloneFrom = {
  readonly fold: doom.Doom
  readonly media: (assets: readonly StoredPicture[]) => Promise<readonly Held[]>
}
type CloneInto = {
  readonly deck: DeckId
  readonly email: string
  readonly name?: string | undefined
  readonly room?: (bytes: number) => Promise<boolean>
}
type CloneFor =
  | { readonly used: string }
  | { readonly copied: DeckId }
  | {
      readonly made: {
        readonly id: string
        readonly author_name: string
        readonly author_handle: string
        readonly name: string
        readonly tags: readonly string[]
        readonly slide_count: number
        readonly slide_outline: readonly string[]
      }
    }

export const copiedBytes = (copies: readonly Copied[]): number =>
  copies.reduce((sum, copy) => sum + copy.bytes + copy.views, 0)

async function copiedViews(store: OriginalStore, from: string, to: string): Promise<number> {
  const into = viewKeys(to)
  let bytes = 0
  for (const [at, view] of viewKeys(from).entries())
    if (await store.copy(view, into[at]!)) bytes += (await store.size(into[at]!)) ?? 0
  return bytes
}

export async function dropCopies(db: Sql, copies: readonly Held[], email: string): Promise<void> {
  if (copies.length > 0) await db.query(queueSql, [copies.map((copy) => copy.key), email])
}

export async function copyObjects(
  db: Sql,
  store: OriginalStore | undefined,
  sources: readonly Held[],
  keyOf: (sha256: StoredPicture) => string,
  email: string,
): Promise<readonly Copied[] | Refused> {
  if (sources.length === 0) return []
  if (store === undefined) return { ok: false, refusal: "storage" }
  await db.query(unqueueSql, [sources.map((source) => keyOf(source.sha256))])
  const copied: Copied[] = []
  const queue = [...sources]
  let missing = false
  const worker = async () => {
    for (let source = queue.shift(); source !== undefined && !missing; source = queue.shift()) {
      const key = keyOf(source.sha256)
      if (await store.copy(source.key, key))
        copied.push({
          key,
          sha256: source.sha256,
          bytes: source.bytes,
          film: source.film ?? null,
          views: await copiedViews(store, source.key, key),
        })
      else missing = true
    }
  }
  const settled = await Promise.allSettled(Array.from({ length: Math.min(copiesTogether, sources.length) }, worker))
  const failed = settled.find((each) => each.status === "rejected")
  if (failed !== undefined) {
    await dropCopies(db, copied, email)
    throw failed.reason
  }
  if (!missing) return copied
  await dropCopies(db, copied, email)
  return { ok: false, refusal: "missing" }
}

export function cleanFold(source: doom.Doom): doom.Doom | undefined {
  const landed = doom.applyEdit(doom.emptyDoom, { ...doom.liveClone(source), rev: doom.rev(1) })
  return doom.isRefusal(landed) ? undefined : landed
}

function named(edit: doom.Edit, source: doom.Doom, name: string | undefined): doom.Edit {
  const deck = [...source.nodes.values()].find((node) => node.type === "deck")
  if (name === undefined || deck === undefined) return edit
  return {
    ...edit,
    writes: [
      ...edit.writes,
      { node: deck.id, prop: "name", value: name },
      { node: deck.id, prop: "nameFollows", value: false },
    ],
  }
}

type Drawn = { readonly asset: string; readonly sha256: StoredPicture; readonly bytes: Uint8Array }

const drawnPicture = ([asset, bytes]: readonly [string, Uint8Array]): Drawn => ({
  asset,
  sha256: digestOf(bytes),
  bytes,
})

async function writeDrawn(
  db: Sql,
  store: OriginalStore | undefined,
  drawn: readonly Drawn[],
  keyOf: (sha256: StoredPicture) => string,
  email: string,
  before: readonly Copied[],
): Promise<readonly Copied[]> {
  if (store === undefined || drawn.length === 0) return []
  const made = drawn.map(({ sha256, bytes }) => ({ key: keyOf(sha256), sha256, bytes: bytes.byteLength, views: 0 }))
  await db.query(unqueueSql, [made.map(({ key }) => key)])
  try {
    for (const { sha256, bytes } of drawn) await store.write(keyOf(sha256), bytes)
  } catch (error) {
    await dropCopies(db, [...before, ...made], email)
    throw error
  }
  return made
}

export async function cloneDeck(
  db: Sql,
  store: OriginalStore | undefined,
  from: CloneFrom,
  into: CloneInto,
  purpose?: CloneFor,
): Promise<{ readonly ok: true; readonly deck: DeckId } | Refused> {
  const cloned = named(doom.liveClone(from.fold), from.fold, into.name)
  const drawn = store === undefined ? [] : [...doom.embeddedPictures(cloned.writes)].map(drawnPicture)
  const edit = {
    ...cloned,
    writes: doom.withStoredPictures(
      doom.emptyDoom,
      cloned.writes,
      new Map(drawn.map((each) => [each.asset, each.sha256])),
    ),
  }
  const read = doom.readEdit({ once: edit.once, author: edit.author, writes: edit.writes }, doom.emptyDoom)
  if (doom.isRefusal(read)) return { ok: false, refusal: "payload" }
  const landed = doom.applyEdit(doom.emptyDoom, { ...read, rev: doom.rev(1) })
  if (doom.isRefusal(landed)) return { ok: false, refusal: "payload" }
  if (into.room !== undefined && !(await into.room(0))) return { ok: false, refusal: "limit" }
  const names = new Set<string>(drawn.map(({ sha256 }) => sha256))
  const sources = await from.media(
    [...deckMedia(landed)].flatMap((asset) => (names.has(asset) ? [] : (readStoredPicture(asset) ?? []))),
  )
  const films = new Set(sources.flatMap(({ sha256, film }) => ((film ?? null) === null ? [] : sha256)))
  const keyOf = (sha: StoredPicture) =>
    films.has(sha) ? filmKey(into.deck, sha, "copy") : mediaKey(into.email, into.deck, sha)
  const held = await copyObjects(db, store, sources, keyOf, into.email)
  if (!Array.isArray(held)) return held as Refused
  const copied: readonly Copied[] = [...held, ...(await writeDrawn(db, store, drawn, keyOf, into.email, held))]
  if (into.room !== undefined && copied.length > 0 && !(await into.room(copiedBytes(copied)))) {
    await dropCopies(db, copied, into.email)
    return { ok: false, refusal: "limit" }
  }
  const counts = doom.countsOf(landed)
  try {
    const inserted = await db.query(cloneSql, [
      into.deck,
      into.email,
      doom.deckName(landed),
      counts.elements,
      counts.slides,
      read.once,
      JSON.stringify(read),
      JSON.stringify(nodeRows(landed, landed.nodes.keys())),
      JSON.stringify(copied),
      purpose !== undefined && "used" in purpose ? purpose.used : null,
      purpose !== undefined && "made" in purpose ? JSON.stringify(purpose.made) : null,
      doom.deckProduct(landed),
      purpose !== undefined && "copied" in purpose ? purpose.copied : null,
    ])
    if (inserted.rows.length > 0) return { ok: true, deck: into.deck }
  } catch (error) {
    await dropCopies(db, copied, into.email)
    throw error
  }
  await dropCopies(db, copied, into.email)
  return { ok: false, refusal: "present" }
}
