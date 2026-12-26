import { limits } from "@airdesign/doom"
import { Client } from "pg"

import type { Sql } from "../platform/pool.js"
import type { Track } from "../signals/signals.js"
import { accountStoredSql } from "./account-room.js"

type Held = { readonly rows: number; readonly bytes: number }
type Files = { readonly files: number; readonly bytes: number }

export type SpaceUsed = {
  readonly database: number
  readonly tables: readonly ({ readonly name: string } & Held)[]
  readonly history: Held & { readonly past: Held }
  readonly pictures: { readonly layers: Held; readonly history: Held }
  readonly originals: Files & { readonly unused: Files }
  readonly people: readonly { readonly email: string; readonly bytes: number }[]
}

const shownPeople = 20
const pictureFloor = 20_000
const inlinePicture = "%data:image/%"

const tablesSql = `
select s.schemaname || '.' || s.relname as name, s.n_live_tup::float8 as rows, pg_total_relation_size(s.relid)::float8 as bytes
from pg_stat_user_tables s order by bytes desc, name`

const editBytes = "pg_column_size(e.edit) + coalesce(pg_column_size(e.replaced), 0)"

const historySql = `
select count(*)::float8 as rows, coalesce(sum(size), 0)::float8 as bytes,
  count(*) filter (where past)::float8 as past_rows, coalesce(sum(size) filter (where past), 0)::float8 as past_bytes
from (
  select ${editBytes} as size, e.rev > d.trimmed and e.landed < now() - make_interval(days => $1) as past
  from deck.doom_edit e join deck.doom d on d.id = e.deck
) edits`

const picturesSql = `
select 'layers' as place, count(*)::float8 as rows, coalesce(sum(pg_column_size(n.node)), 0)::float8 as bytes
from deck.doom_node n where pg_column_size(n.node) >= $1 and n.node::text like $2
union all
select 'history', count(*)::float8, coalesce(sum(${editBytes}), 0)::float8
from deck.doom_edit e
where ${editBytes} >= $1 and (e.edit::text like $2 or e.replaced::text like $2)`

const originalsSql = `
select count(*)::float8 as files, coalesce(sum(size), 0)::float8 as bytes,
  count(*) filter (where unused)::float8 as unused_files, coalesce(sum(size) filter (where unused), 0)::float8 as unused_bytes
from (
  select m.bytes + m.view_bytes as size, not exists (
    select 1 from deck.doom_node n where n.deck = m.deck and strpos(n.node::text, m.sha256) > 0
  ) as unused
  from deck.media m
  union all
  select t.bytes + t.view_bytes, false from deck.template_media t
) held`

const peopleSql = `
select holder.email, ${accountStoredSql("holder.email")}::float8 as bytes
from (
  select owner as email from deck.doom
  union select account from deck.edit_bytes
  union select account from deck.media
  union select owner from deck.template
) holder
where holder.email is not null
order by bytes desc, holder.email limit $1`

const hiddenInnerShadowsSql = `
select count(*)::float8 as layers, count(distinct n.deck)::float8 as decks
from deck.doom_node n
where n.parent is not null and n.node->'effects' @> '[{"kind": "innerShadow"}]' and n.node->'fills' @> '[{}]'
  and coalesce(n.node->'geometry'->>'kind', 'rect') in ('rect', 'ellipse')`

export async function spaceUsed(deck: Sql): Promise<SpaceUsed> {
  const one = async <Row extends object>(sql: string, values: readonly unknown[] = []) =>
    (await deck.query<Row>(sql, [...values])).rows
  const [size] = await one<{ bytes: number }>("select pg_database_size(current_database())::float8 as bytes")
  const tables = await one<{ name: string } & Held>(tablesSql)
  const [history] = await one<Held & { past_rows: number; past_bytes: number }>(historySql, [limits.undoDays])
  const pictures = await one<{ place: string } & Held>(picturesSql, [pictureFloor, inlinePicture])
  const [originals] = await one<Files & { unused_files: number; unused_bytes: number }>(originalsSql)
  const people = await one<{ email: string; bytes: number }>(peopleSql, [shownPeople])
  const pictured = (place: string): Held => {
    const found = pictures.find((row) => row.place === place)!
    return { rows: found.rows, bytes: found.bytes }
  }
  return {
    database: size!.bytes,
    tables,
    history: {
      rows: history!.rows,
      bytes: history!.bytes,
      past: { rows: history!.past_rows, bytes: history!.past_bytes },
    },
    pictures: { layers: pictured("layers"), history: pictured("history") },
    originals: {
      files: originals!.files,
      bytes: originals!.bytes,
      unused: { files: originals!.unused_files, bytes: originals!.unused_bytes },
    },
    people,
  }
}

export async function reportSpace(url: string, track: Track, milliseconds = 20_000): Promise<void> {
  const client = new Client({
    connectionString: url,
    application_name: "space-count",
    statement_timeout: milliseconds,
    connectionTimeoutMillis: milliseconds,
  })
  client.on("error", () => undefined)
  try {
    await client.connect()
    const used = await spaceUsed(client)
    const table = (name: string) => used.tables.find((each) => each.name === name)?.bytes ?? 0
    const { rows } = await client.query<{ layers: number; decks: number }>(hiddenInnerShadowsSql)
    track(undefined, {
      event: "space_used",
      properties: {
        database: used.database,
        edits: table("deck.doom_edit"),
        layers: table("deck.doom_node"),
        edits_past_undo: used.history.past.bytes,
        pictures_in_edits: used.pictures.history.bytes,
        pictures_in_layers: used.pictures.layers.bytes,
        originals: used.originals.bytes,
        originals_unused: used.originals.unused.bytes,
        hidden_inner_shadow_layers: rows[0]!.layers,
        hidden_inner_shadow_decks: rows[0]!.decks,
      },
    })
  } finally {
    await client.end().catch(() => undefined)
  }
}
