import { isSlideFormat, readDeckId, type DeckId, type DoomRefusal, type SlideFormat } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"
import * as doom from "@airdesign/doom"

import { definitionRefused } from "@airdesign/agent"
import { inOpenTransaction, inTransaction, isUniqueViolation, type Sql } from "../platform/pool.js"
import { chargedSql } from "./account-room.js"
import { type Part, partOf, partSql, seedsOf } from "./doom-edit-part.js"
import { nodeRows, writeNodesSql } from "./doom-rows.js"
import { readRunRecord, readRunTimes } from "./doom-run-record.js"
import { trimAfterSave } from "./history-trim.js"
import { positionRows } from "./doom-run-positions.js"
import { startAuthor, startEdit, type DeckStart } from "./doom-start.js"
import { byPerson, proves, type EditBy } from "./edit-by.js"
import { type DeckRole, editorSql, mayEdit } from "./deck-access.js"

const headSql =
  "select id, rev, trashed is not null as trashed, deck.deck_role(id, $2) as role from deck.doom where id = $1"

const openWith = (onces: string, role: string, nodes = "") => `
select s.id, s.owner, s.rev, s.name, s.trashed is not null as trashed, ${role} as role,
  jsonb_build_object(
    'rev', s.rev,
    'nodes', coalesce(n.nodes, '{}'::jsonb),
    'revs', coalesce(n.revs, '{}'::jsonb),
    'onces', ${onces},
    'runs', s.runs
  ) as fold
from deck.doom s cross join lateral (
  select jsonb_object_agg(r.id, r.node) as nodes, jsonb_object_agg(r.id, r.revs) as revs
  from deck.doom_node r where r.deck = s.id${nodes}
) n
where s.id = $1`

const allOnces =
  "coalesce((select jsonb_object_agg(e.once, e.rev) from deck.doom_edit e where e.deck = s.id), '{}'::jsonb)"
const askedOnces = `coalesce((select jsonb_object_agg(e.once, e.rev) from deck.doom_edit e
  where e.deck = s.id and (e.once = any($3::text[]) or e.rev > $4::integer)), '{}'::jsonb)`
const callerRole = "deck.deck_role(s.id, $2)"
export const openSql = openWith("'{}'::jsonb", "null")
const readSql = openWith(allOnces, callerRole)
const askedSql = openWith(askedOnces, callerRole)
const heldNodes = (at: string) => ` and r.id not in (
  with recursive gone(id) as (
    select g.id from deck.doom_node g
    where g.deck = s.id and (g.node -> 'parent') = 'null'::jsonb and not (g.id = any(${at}::text[]))
    union
    select c.id from deck.doom_node c join gone on c.deck = s.id and (c.node -> 'parent' ->> 'id') = gone.id
  ) select id from gone)`
const heldSql = openWith(allOnces, callerRole, heldNodes("$3"))
const askedHeldSql = openWith(askedOnces, callerRole, heldNodes("$5"))

const insertSql = `
with inserted as (
  insert into deck.doom (id, owner, name, rev, runs, elements, slides, stored)
  values ($1, $2, $3, $4, $5::jsonb, $6, $7, octet_length($9::text))
  on conflict (id) do nothing
  returning id, rev
),
logged as (
  insert into deck.doom_edit (deck, rev, once, edit) select id, rev, $8, $9::jsonb from inserted returning deck, rev
),
landed as (select id from inserted),
${chargedSql("inserted", "$2", "octet_length($9::text)")},
written as (${writeNodesSql.replace("$NODES", "$10")})
select pg_notify('deck', deck || ':' || rev::text) as notified from logged`

const updateSql = `
with updated as (
  update deck.doom
  set rev = $2, runs = coalesce($3::jsonb, runs), elements = $4, slides = $5, name = coalesce($6, name), edited = now(),
    stored = stored + octet_length($9::text) + coalesce(octet_length($11::text), 0)
  where id = $1 and rev = $7 and removals = $14 and ${editorSql("id", "$13")} and trashed is null
  returning id, rev
),
logged as (
  insert into deck.doom_edit (deck, rev, once, edit, replaced) select id, rev, $8, $9::jsonb, $11::jsonb from updated returning deck, rev
),
landed as (select id from updated),
${chargedSql("updated", "$13", "octet_length($9::text) + coalesce(octet_length($11::text), 0)")},
written as (${writeNodesSql.replace("$NODES", "$10")})
select rev, pg_notify('deck', deck || ':' || rev::text) as notified,
  case when $12::integer > 0 then deck.discard_undo_rows(deck, $13, rev, $12) end as discarded
from logged`

const sinceSql = `
select deck.deck_role(s.id, $4) as role, s.rev, s.trashed is not null as trashed, $2 < s.trimmed as trimmed,
  case when deck.deck_role(s.id, $4) is not null and s.trashed is null and $2 >= s.trimmed then coalesce(
    (select jsonb_agg(jsonb_build_object('rev', e.rev, 'edit', e.edit) order by e.rev)
     from (select rev, edit, bytes, sum(bytes) over (order by rev) as upto
       from (select rev, edit, octet_length(edit::text) as bytes
         from deck.doom_edit where deck = s.id and rev > $2 order by rev limit $3) page) e
     where e.upto <= $5 or e.upto = e.bytes),
    '[]'::jsonb
  ) else '[]'::jsonb end as edits
from deck.doom s where s.id = $1`

const attempts = 8
const answerEdits = 100

type Stored = {
  readonly id: string
  readonly rev: number
  readonly trashed: boolean
  readonly role: DeckRole | null
}
const refusal = (kind: Exclude<DoomRefusal, { refusal: "edit" }>["refusal"]) => ({ ok: false, refusal: kind }) as const

const storedAsset = /^[0-9a-f]{64}$/

const picturesOf = (paints: unknown): readonly string[] =>
  Array.isArray(paints)
    ? (paints as readonly doom.Paint[]).flatMap((paint) => (paint.kind === "image" ? [paint.asset] : []))
    : []

function unstoredPicture(part: doom.Doom, writes: readonly doom.Write[]): doom.Refusal | undefined {
  for (const { node, prop, value } of writes) {
    if (prop !== "fills" && prop !== "strokes") continue
    const held = new Set(picturesOf(doom.propOf(part.nodes.get(node), prop)))
    if (picturesOf(value).some((asset) => !storedAsset.test(asset) && !held.has(asset)))
      return { refused: "shape", node, prop, field: "asset" }
  }
  return undefined
}

function editRefusal(refused: doom.Refusal) {
  return { ok: false, refusal: "edit", ...refused } as const
}

async function readStored(db: Sql, deck: DeckId, email: string): Promise<Stored | undefined> {
  return (await db.query<Stored>(headSql, [deck, email])).rows[0]
}

function unreadable(stored: { readonly role: DeckRole | null; readonly trashed: boolean } | undefined) {
  if (stored === undefined) return refusal("deck")
  if (stored.role === null) return refusal("owner")
  return stored.trashed ? refusal("deck") : undefined
}

function* changedNodes(part: doom.Doom, next: doom.Doom): Iterable<doom.NodeId> {
  for (const [id, node] of next.nodes) if (part.nodes.get(id) !== node) yield id
}

export async function createDoom(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly onces?: readonly string[] },
  email: string,
  start: DeckStart = {},
  created?: () => void,
  room?: () => Promise<boolean>,
) {
  if ((await readStored(db, parsed.deck, email)) === undefined) {
    if (room !== undefined && !(await room())) return refusal("limit")
    const format = start.format ?? (await accountFormat(db, email))
    const edit = { ...startEdit({ ...start, format }), rev: doom.rev(1) }
    const started = doom.applyEdit(doom.emptyDoom, edit)
    if (doom.isRefusal(started)) throw new Error(`the starting doom was refused: ${started.refused}`)
    const counts = doom.countsOf(started)
    const inserted = await db.query(insertSql, [
      parsed.deck,
      email,
      doom.deckName(started),
      1,
      JSON.stringify(doom.runsToJson(started.runs)),
      counts.elements,
      counts.slides,
      edit.once,
      JSON.stringify(doom.readEdit({ once: edit.once, author: edit.author, writes: edit.writes }, doom.emptyDoom)),
      JSON.stringify(nodeRows(started, started.nodes.keys())),
    ])
    if (inserted.rows.length > 0) created?.()
  }
  return openDoom(db, parsed, email)
}

export async function accountFormat(db: Sql, email: string): Promise<SlideFormat> {
  const { rows } = await db.query<{ format: string }>("select format from deck.account_format where owner = $1", [
    email,
  ])
  const format = rows[0]?.format
  return isSlideFormat(format) ? format : "wide"
}

export async function pickFormat(db: Sql, email: string, format: SlideFormat): Promise<void> {
  await db.query(
    `insert into deck.account_format (owner, format) values ($1, $2)
    on conflict (owner) do update set format = excluded.format`,
    [email, format],
  )
}

export async function openDoom(
  db: Sql,
  parsed: {
    readonly deck: DeckId
    readonly trashed?: true | undefined
    readonly onces?: readonly string[] | undefined
    readonly after?: number | undefined
    readonly held?: readonly string[] | undefined
  },
  email: string,
) {
  const { deck, onces, after, held } = parsed
  const asked = onces !== undefined || after !== undefined
  const named = asked ? [deck, email, onces ?? [], after ?? null] : [deck, email]
  const sql = held === undefined ? (asked ? askedSql : readSql) : asked ? askedHeldSql : heldSql
  const found = (
    await db.query<Stored & { readonly fold: unknown }>(sql, held === undefined ? named : [...named, held])
  ).rows[0]
  if (found === undefined) return refusal("deck")
  if (found.role === null) return refusal("owner")
  if (found.trashed !== (parsed.trashed === true) || (found.trashed && found.role !== "owner")) return refusal("deck")
  return { ok: true, deck: parsed.deck, rev: found.rev, fold: found.fold, role: found.role } as const
}

const runUndoRoom = 1.1

export async function editDoom(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly edit: Readonly<Record<string, unknown>> },
  by: EditBy,
  still: (part: doom.Doom) => boolean = () => true,
  stores = Number.POSITIVE_INFINITY,
  trim = false,
) {
  if (!proves(by, parsed.edit)) return editRefusal({ refused: "shape" })
  const { email } = by
  const { seeds, regrouped, removed: nulled, relinked } = seedsOf(parsed.edit)
  let removed = nulled
  let back: string[] = relinked
  const once = typeof parsed.edit.once === "string" ? parsed.edit.once : ""
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const stored = (await db.query<Part>(partSql, [parsed.deck, seeds, once, regrouped, removed, back, email])).rows[0]
    const refused = unreadable(stored)
    if (refused !== undefined || stored === undefined) return refused ?? refusal("deck")
    if (!mayEdit(stored.role)) return refusal("owner")
    if (stored.landed !== null) return { ok: true, deck: parsed.deck, rev: stored.landed } as const
    const room = parsed.edit.runUndo === undefined ? stores : stores * runUndoRoom
    if (Number(stored.stored) >= room) return editRefusal({ refused: "limit", field: "account" })
    if (!stored.owns && Number(stored.others) >= room) return editRefusal({ refused: "limit", field: "deck" })
    const part = partOf(stored)
    if (part === undefined) return refusal("payload")
    if (!still(part)) return refusal("stale")
    const asked = doom.readEdit(parsed.edit, part)
    if (doom.isRefusal(asked)) return editRefusal(asked)
    const unsafe = definitionRefused(part, asked.writes)
    if (unsafe !== undefined)
      return editRefusal({ refused: "shape", prop: unsafe.field as doom.WriteKey, field: unsafe.note })
    const unstored = unstoredPicture(part, asked.writes)
    if (unstored !== undefined) return editRefusal(unstored)
    const read = doom.completedEdit(part, asked)
    const landed = { ...read, rev: doom.rev(part.rev + 1) }
    const landing = doom.landEdit(part, landed, {
      accepting: true,
      counts: () => ({ elements: stored.elements, slides: stored.slides }),
      deck: () => stored.has_deck,
    })
    if (doom.isRefusal(landing)) return editRefusal(landing)
    if (landing.doom === part) return { ok: true, deck: parsed.deck, rev: part.rev } as const
    const unread = [...doom.leavingRoots(part.nodes, landing.doom.nodes, landed.writes)].filter(
      (root) => !removed.includes(root),
    )
    const unreadBack = [...doom.returningRoots(part.nodes, landing.doom.nodes, landed.writes)].filter(
      (root) => !back.includes(root),
    )
    if (unread.length > 0 || unreadBack.length > 0) {
      removed = [...removed, ...unread]
      back = [...back, ...unreadBack]
      continue
    }
    const next = landing.doom
    const touched = nodeRows(next, changedNodes(part, next))
    const discarded = part.nodes.size - [...part.nodes.keys()].filter((id) => next.nodes.has(id)).length
    const deck = touched.find((row) => row.type === "deck")
    const runsMoved =
      next.runs.size !== part.runs.size || [...next.runs].some(([name, run]) => part.runs.get(name) !== run)
    const run = read.author.kind === "agent" ? read.author.run : undefined
    const replaced =
      run === undefined && read.runUndo === undefined ? null : JSON.stringify(doom.replacedBy(part, landed))
    try {
      const write = (client: Sql) =>
        client.query(updateSql, [
          parsed.deck,
          landed.rev,
          runsMoved ? JSON.stringify(doom.runsToJson(next.runs)) : null,
          stored.elements + landing.delta.elements,
          stored.slides + landing.delta.slides,
          deck === undefined ? null : ((deck.node as { name?: string }).name ?? ""),
          part.rev,
          landed.once,
          JSON.stringify(read),
          JSON.stringify(touched),
          replaced,
          discarded,
          email,
          stored.removals,
        ])
      const wrote = await (inOpenTransaction(db) ? inTransaction(db, write) : write(db))
      if (wrote.rows.length > 0) {
        await trimAfterSave(db, parsed.deck, trim)
        return { ok: true, deck: parsed.deck, rev: landed.rev } as const
      }
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
    }
  }
  return refusal("stale")
}

type Caught = Omit<Stored, "id"> & {
  readonly trimmed: boolean
  readonly edits: readonly { readonly rev: number; readonly edit: object }[]
}

export async function sinceDoom(db: Sql, parsed: { readonly deck: DeckId; readonly rev: number }, email: string) {
  const stored = (await db.query<Caught>(sinceSql, [parsed.deck, parsed.rev, answerEdits, email, limits.body])).rows[0]
  const refused = unreadable(stored)
  if (refused !== undefined || stored === undefined) return refused ?? refusal("deck")
  if (parsed.rev > stored.rev || stored.trimmed) return refusal("cursor")
  const edits = stored.edits.map((row) => ({ ...row.edit, rev: row.rev }))
  return { ok: true, deck: parsed.deck, rev: stored.rev, role: stored.role ?? undefined, edits } as const
}

export async function runDoom(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly run: string },
  email: string,
  bound: number = doom.limits.bytes,
) {
  const stored = await readStored(db, parsed.deck, email)
  const refused = unreadable(stored)
  if (refused !== undefined || stored === undefined) return refused ?? refusal("deck")
  const result = await readRunRecord(db, parsed.deck, parsed.run, bound)
  return result.ok ? { ...result, deck: parsed.deck, rev: stored.rev } : result
}

export async function runTimesDoom(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly runs: readonly string[] },
  email: string,
) {
  const stored = await readStored(db, parsed.deck, email)
  const refused = unreadable(stored)
  if (refused !== undefined || stored === undefined) return refused ?? refusal("deck")
  return { ok: true, deck: parsed.deck, times: await readRunTimes(db, parsed.deck, parsed.runs) } as const
}

export async function runPositions(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly rev: number; readonly nodes: readonly doom.NodeId[] },
  email: string,
): Promise<doom.LayerPositions | undefined> {
  if (unreadable(await readStored(db, parsed.deck, email)) !== undefined) return undefined
  const rows = await positionRows(db, parsed.deck, parsed.rev, parsed.nodes)
  const parents = new Map<doom.NodeId, doom.NodeId>()
  const rotations = new Map<doom.NodeId, number>()
  for (const { node, prop, value } of rows) {
    const id = doom.readNodeId(node)
    if (id === undefined) return undefined
    if (prop === "parent") {
      const parent = doom.props.parent.read(value)
      if (doom.isRefusal(parent)) return undefined
      if (parent !== null) parents.set(id, parent.id)
    } else if (value !== null) {
      const box = doom.props.box.read(value)
      if (doom.isRefusal(box)) return undefined
      rotations.set(id, box.rotation)
    }
  }
  return { parent: (node) => parents.get(node), rotation: (node) => rotations.get(node) ?? 0 }
}

export async function doomRev(db: Sql, deck: DeckId, email: string) {
  const stored = await readStored(db, deck, email)
  const refused = unreadable(stored)
  if (refused !== undefined || stored === undefined) return refused ?? refusal("deck")
  return { ok: true, rev: stored.rev } as const
}

const listSql = `
select id, name, rev, (extract(epoch from created) * 1000000)::bigint::text as made from deck.doom
where owner = $1 and trashed is null
  and ($2::bigint is null or ((extract(epoch from created) * 1000000)::bigint, id) < ($2::bigint, $3::text))
order by created desc, id desc
limit $4`

const cursorShape = /^(\d{1,16})_([A-Za-z0-9_-]{1,64})$/

export async function listDoom(
  db: Sql,
  email: string,
  after: string | undefined,
  limit: number,
): Promise<
  | {
      readonly ok: true
      readonly decks: readonly { readonly deck: DeckId; readonly name: string; readonly rev: number }[]
      readonly next?: string
    }
  | DoomRefusal
> {
  const cursor = after === undefined ? [null, null] : cursorShape.exec(after)?.slice(1)
  if (cursor === undefined) return refusal("cursor")
  const found = (
    await db.query<{ id: string; name: string; rev: number; made: string }>(listSql, [email, ...cursor, limit + 1])
  ).rows
  const decks = found.slice(0, limit).flatMap((row) => {
    const id = readDeckId(row.id)
    return id.ok ? [{ deck: id.deck, name: row.name, rev: row.rev }] : []
  })
  const last = found.length > limit ? found[limit - 1] : undefined
  return { ok: true, decks, ...(last === undefined ? {} : { next: `${last.made}_${last.id}` }) }
}

const onceRunSql = `
select edit -> 'author' ->> 'run' as run from deck.doom_edit
join deck.doom on deck.doom.id = deck.doom_edit.deck
where ${editorSql("deck.doom.id", "$1")} and deck.doom_edit.deck = $2 and deck.doom_edit.once = $3`

export async function spendOnce(db: Sql, email: string, deck: string, once: string): Promise<string | undefined> {
  const named = readDeckId(deck)
  if (named.ok)
    await editDoom(db, { deck: named.deck, edit: { once, author: startAuthor, writes: [] } }, byPerson(email))
  return (await db.query<{ run: string | null }>(onceRunSql, [email, deck, once])).rows[0]?.run ?? undefined
}

export async function lastAgentRead(db: Sql, deck: DeckId, agent: string) {
  const { rows } = await db.query<{ rev: number }>(
    "select rev from deck.doom_agent_read where deck = $1 and agent = $2",
    [deck, agent],
  )
  return rows[0] === undefined ? undefined : doom.rev(rows[0].rev)
}

export async function rememberAgentRead(db: Sql, deck: DeckId, agent: string, rev: doom.Rev): Promise<void> {
  await db.query(
    `insert into deck.doom_agent_read as seen (deck, agent, rev) values ($1, $2, $3)
    on conflict (deck, agent) do update set rev = excluded.rev where seen.rev < excluded.rev`,
    [deck, agent, rev],
  )
}

export async function landedAt(db: Sql, deck: DeckId, once: string): Promise<doom.Rev | undefined> {
  const { rows } = await db.query<{ rev: number }>("select rev from deck.doom_edit where deck = $1 and once = $2", [
    deck,
    once,
  ])
  const rev = rows[0]?.rev
  return rev === undefined ? undefined : doom.rev(rev)
}

export async function personRevs(db: Sql, deck: DeckId, revs: readonly doom.Rev[]) {
  const { rows } = await db.query<{ rev: number }>(
    "select rev from deck.doom_edit where deck = $1 and rev = any($2::integer[]) and edit #>> '{author,kind}' = 'person'",
    [deck, revs],
  )
  return new Set(rows.map(({ rev }) => doom.rev(rev)))
}

export async function removeDeletedLayers(db: Sql, batch = 1000): Promise<number> {
  const { rows } = await db.query<{ removed: number }>("select deck.remove_deleted_layers($1, $2) as removed", [
    limits.undoDays,
    batch,
  ])
  return rows[0]?.removed ?? 0
}
export { byAgent, byPerson, type EditBy } from "./edit-by.js"
