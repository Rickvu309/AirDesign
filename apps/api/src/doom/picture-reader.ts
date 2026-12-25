import type { DeckId, StoredPicture } from "@airdesign/catalog"

import type { Sql } from "../platform/pool.js"
import { type DeckRole, mayEdit } from "./deck-access.js"

const headSql = "select deck.deck_role(id, $2) as role, rev, created from deck.doom where id = $1"

const named = '(@ like_regex "^[0-9a-f]{64}$")'
const picturesIn = (paints: string) =>
  `jsonb_path_query_array(n.node, '$.${paints}[*] ? (@.kind == "image" && !(@.visible == false)).asset ? ${named}')`

const shownSql = `
with recursive layers as materialized (
  select n.id, ${picturesIn("fills")} || ${picturesIn("strokes")}
    || case when n.node #>> '{origin,block}' = 'figure'
      then jsonb_path_query_array(n.node, 'strict $.origin.props.parts[*].shape.**.stored ? ${named}', '{}', true)
      when n.type = 'deck' then jsonb_path_query_array(n.node, 'strict $.film.** ? ${named}', '{}', true)
      else '[]'::jsonb end as pictures
  from deck.doom_node n where n.deck = $1
), up(layer, at) as (
  select id, id from layers where pictures <> '[]'::jsonb
  union
  select up.layer, n.parent from up join deck.doom_node n on n.deck = $1 and n.id = up.at
  where n.parent is not null and n.node -> 'hidden' is distinct from 'true'::jsonb
)
select distinct jsonb_array_elements_text(l.pictures) as sha256
from up join deck.doom_node d on d.deck = $1 and d.id = up.at and d.type = 'deck' join layers l on l.id = up.layer`

type Head = { readonly role: DeckRole | null; readonly rev: number; readonly created: Date }
type Shown = { readonly at: string; readonly pictures: Promise<ReadonlySet<string>> }

const shown = new Map<DeckId, Shown>()
const shownKept = 1_000

async function readShown(db: Sql, deck: DeckId): Promise<ReadonlySet<string>> {
  const { rows } = await db.query<{ sha256: string }>(shownSql, [deck])
  return new Set(rows.map((row) => row.sha256))
}

function shownPictures(db: Sql, deck: DeckId, head: Head): Promise<ReadonlySet<string>> {
  const at = `${String(head.rev)} ${String(head.created.getTime())}`
  const held = shown.get(deck)
  if (held?.at === at) return held.pictures
  const reading: Shown = { at, pictures: readShown(db, deck) }
  shown.delete(deck)
  shown.set(deck, reading)
  if (shown.size > shownKept) shown.delete(shown.keys().next().value!)
  reading.pictures.catch(() => {
    if (shown.get(deck) === reading) shown.delete(deck)
  })
  return reading.pictures
}

export type PictureReader = (sha256: StoredPicture) => boolean

export async function pictureReader(db: Sql, deck: DeckId, email: string): Promise<PictureReader | undefined> {
  const head = (await db.query<Head>(headSql, [deck, email])).rows[0]
  if (head === undefined || head.role === null) return undefined
  if (mayEdit(head.role)) return () => true
  const pictures = await shownPictures(db, deck, head)
  return (sha256) => pictures.has(sha256)
}
