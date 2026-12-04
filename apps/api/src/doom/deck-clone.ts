import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { nodeRows, writeNodesSql } from "./doom-rows.js"
import { mediaKey } from "./media.js"

const cloneSql = `
with inserted as (
  insert into deck.doom (id, owner, name, rev, runs, elements, slides)
  values ($1, $2, $3, 1, '{}'::jsonb, $4, $5)
  on conflict (id) do nothing
  returning id, rev
),
logged as (
  insert into deck.doom_edit (deck, rev, once, edit) select id, rev, $6, $7::jsonb from inserted returning deck, rev
),
landed as (select id from inserted),
written as (${writeNodesSql.replace("$NODES", "$8")}),
copied as (
  insert into deck.media (key, deck, sha256, bytes)
  select m.key, landed.id, m.sha256, m.bytes
  from landed, jsonb_to_recordset($9::jsonb) as m(key text, sha256 text, bytes integer)
),
used as (
  update deck.template set use_count = use_count + 1 where id = $10 and exists (select 1 from inserted)
)
select id from inserted`

const sourcesSql = "select sha256, key, bytes from deck.media where deck = $1 and sha256 = any($2::text[])"
const queueSql = `
insert into deck.original_delete (key, owner, expires)
select key, $2, now() from unnest($1::text[]) as key
on conflict (key) do nothing`

type Copied = { readonly key: string; readonly sha256: string; readonly bytes: number }
type Refused = { readonly ok: false; readonly refusal: "payload" | "storage" | "present" }

export type CloneFrom = { readonly deck: DeckId; readonly fold: doom.Doom }
export type CloneInto = { readonly deck: DeckId; readonly email: string; readonly name?: string | undefined }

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

async function copyMedia(
  db: Sql,
  store: OriginalStore | undefined,
  from: DeckId,
  into: CloneInto,
  assets: ReadonlySet<string>,
): Promise<readonly Copied[] | Refused> {
  if (assets.size === 0) return []
  const sources = (await db.query<Copied>(sourcesSql, [from, [...assets]])).rows
  if (sources.length === 0) return []
  if (store === undefined) return { ok: false, refusal: "storage" }
  const copied: Copied[] = []
  for (const source of sources) {
    const bytes = await store.read(source.key)
    if (bytes === undefined) continue
    const key = mediaKey(into.email, into.deck, source.sha256)
    await store.write(key, bytes)
    copied.push({ key, sha256: source.sha256, bytes: source.bytes })
  }
  return copied
}

export async function cloneDeck(
  db: Sql,
  store: OriginalStore | undefined,
  from: CloneFrom,
  into: CloneInto,
  template: string | null = null,
): Promise<{ readonly ok: true; readonly deck: DeckId } | Refused> {
  const edit = named(doom.liveClone(from.fold), from.fold, into.name)
  const read = doom.readEdit({ once: edit.once, author: edit.author, writes: edit.writes }, doom.emptyDoom)
  if (doom.isRefusal(read)) return { ok: false, refusal: "payload" }
  const landed = doom.applyEdit(doom.emptyDoom, { ...read, rev: doom.rev(1) })
  if (doom.isRefusal(landed)) return { ok: false, refusal: "payload" }
  const copied = await copyMedia(db, store, from.deck, into, doom.imageAssets(landed))
  if (!Array.isArray(copied)) return copied as Refused
  const counts = doom.countsOf(landed)
  const keys = copied.map((each) => each.key)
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
      template,
    ])
    if (inserted.rows.length > 0) return { ok: true, deck: into.deck }
  } catch (error) {
    if (keys.length > 0) await db.query(queueSql, [keys, into.email])
    throw error
  }
  return { ok: false, refusal: "present" }
}
