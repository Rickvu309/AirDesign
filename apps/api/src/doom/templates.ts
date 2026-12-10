import {
  templateLimits,
  type AgentTemplateScope,
  type DeckId,
  type TemplateScope,
  type TemplateVisibility,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { styleOf } from "@airdesign/taste"

import type { OriginalStore } from "../platform/original-store.js"
import { type Sql, withLock } from "../platform/pool.js"
import { type Held, cleanFold, cloneDeck, copyObjects, dropCopies } from "./deck-clone.js"
import { type PeopleOf, type Tell, inviteOnce } from "./deck-share.js"
import { openDoom, openSql } from "./doom-deck.js"
import { namedBytes, shownMedia } from "./media.js"

type Refused = {
  readonly ok: false
  readonly refusal: "missing" | "owner" | "field" | "limit" | "deck" | "payload" | "storage"
}
const refused = (refusal: Refused["refusal"]): Refused => ({ ok: false, refusal })

type TemplateRow = {
  readonly id: string
  readonly deck: DeckId | null
  readonly owner: string
  readonly author_name: string
  readonly author_handle: string
  readonly name: string
  readonly description: string
  readonly tags: readonly string[]
  readonly visibility: TemplateVisibility
  readonly slide_count: number
  readonly slide_outline: readonly string[]
  readonly theme_summary: object
  readonly use_count: number
  readonly published_rev: number | null
  readonly published_at: Date | null
  readonly rev: number | null
}

type ListedRow = TemplateRow & { readonly preview_fold: unknown }

const columns = `t.id, t.deck, t.owner, t.author_name, t.author_handle, t.name, t.description, t.tags, t.visibility,
  t.slide_count, t.slide_outline, t.theme_summary, t.use_count, t.published_rev, t.published_at,
  (select rev from deck.doom where id = t.deck) as rev`

const readableSql = `
select ${columns} from deck.template t
where t.id = $1 and deck.can_read_template(t.id, $2) and (t.owner = $2 or t.published_fold is not null)`

const ofDeckSql = `select ${columns} from deck.template t where t.deck = $1 and deck.deck_role(t.deck, $2) is not null`

const deckMediaSql = "select sha256, key, bytes from deck.media where deck = $1 and sha256 = any($2::text[])"

const ownedSql = `select ${columns} from deck.template t where t.id = $1 and t.owner = $2`

const at = "coalesce(t.published_at, 'infinity'::timestamptz)"
const order = `${at} desc, t.id desc`
const scopes: Readonly<Record<TemplateScope, string>> = {
  mine: "t.owner = viewer.email",
  shared: `t.owner <> viewer.email and t.published_fold is not null
    and exists (select 1 from deck.template_share s where s.template_id = t.id and s.email = viewer.email)`,
  community: "t.visibility = 'community' and t.published_fold is not null",
}
const previewFold = "jsonb_set(t.preview_fold, '{revs}', '{}'::jsonb)"
const listedColumns = `${columns}, ${previewFold} as preview_fold`

const cursorOf = (scope: TemplateScope) => `
with viewer as (select $1::text as email)
select ${at} as at, t.id from deck.template t, viewer where t.id = $2 and ${scopes[scope]}`

const listSql = (scope: TemplateScope) => `
with cursor as (${cursorOf(scope)})
select ${listedColumns} from deck.template t, (select $1::text as email) viewer
where ${scopes[scope]}
  and ($2::text is null or (${at}, t.id) < (select at, id from cursor))
order by ${order}
limit $3`

const findScopes: Readonly<Record<AgentTemplateScope, string>> = {
  ...scopes,
  all: `(${scopes.mine}) or (${scopes.shared}) or (${scopes.community})`,
}
const findSql = (scope: AgentTemplateScope) => `
with viewer as (select $1::text as email)
select ${columns} from deck.template t, viewer
where (${findScopes[scope]})
  and ($2::text is null or t.name ilike $2 or t.description ilike $2
    or exists (select 1 from unnest(t.tags) as tag where tag ilike $2))
order by ${order}
limit $3`

const likePattern = (words: string) => `%${words.replace(/[\\%_]/g, (special) => `\\${special}`)}%`

const creatorSql = `
select ${listedColumns} from deck.template t
where t.owner = $1 and ${scopes.community}
order by ${order}
limit 200`

const publishSql = `
with published as (
  update deck.template as t set
    name = coalesce($3, t.name), description = coalesce($4, t.description), tags = coalesce($5::text[], t.tags),
    author_name = coalesce($6, t.author_name), author_handle = coalesce($7, t.author_handle),
    published_fold = $8::jsonb, preview_fold = $9::jsonb, published_rev = $10, published_at = now(),
    slide_count = $11, slide_outline = $12::jsonb, theme_summary = $13::jsonb, visibility = coalesce($15, t.visibility)
  where t.id = $1 and t.owner = $2 and exists (select 1 from deck.doom d where d.id = t.deck and d.owner = t.owner)
  returning t.id
), kept as (
  insert into deck.template_media (template_id, sha256, key, bytes)
  select published.id, m.sha256, m.key, m.bytes
  from published, jsonb_to_recordset($14::jsonb) as m(sha256 text, key text, bytes integer)
  on conflict do nothing
), unheld as (
  delete from deck.template_media media using published
  where media.template_id = published.id and not (media.sha256 = any($16::text[]))
  returning media.key
), queued as (
  insert into deck.original_delete (key, owner, expires)
  select unheld.key, $2, now() + interval '15 minutes' from unheld
  on conflict (key) do nothing
)
select id from published`

const sourcesSql = `
select m.sha256, m.key, m.bytes from deck.media m
where m.deck = $1 and m.sha256 = any($2::text[])
  and not exists (select 1 from deck.template_media kept where kept.template_id = $3 and kept.sha256 = m.sha256)`

const templateMediaSql =
  "select sha256, key, bytes from deck.template_media where template_id = $1 and sha256 = any($2::text[])"

const templateKey = (template: string, sha256: string) => `templates/${template}/${sha256}`

export function templateSummary(row: TemplateRow, email: string) {
  const mine = row.owner === email
  return {
    template: row.id,
    name: row.name,
    description: row.description,
    tags: [...row.tags],
    visibility: row.visibility,
    author: { name: row.author_name, handle: row.author_handle },
    slideCount: row.slide_count,
    slideOutline: [...row.slide_outline],
    themeSummary: row.theme_summary,
    useCount: row.use_count,
    publishedAt: row.published_at?.toISOString() ?? null,
    publishedRev: row.published_rev,
    mine,
    ...(mine && row.deck !== null ? { deck: row.deck, rev: row.rev } : {}),
  }
}

function listedSummary(row: ListedRow, email: string) {
  const summary = templateSummary(row, email)
  return row.preview_fold === null ? summary : { ...summary, preview: row.preview_fold }
}

async function readable(db: Sql, template: string, email: string): Promise<TemplateRow | undefined> {
  return (await db.query<TemplateRow>(readableSql, [template, email])).rows[0]
}

async function owned(db: Sql, template: string, email: string): Promise<TemplateRow | Refused> {
  const row = (await db.query<TemplateRow>(ownedSql, [template, email])).rows[0]
  if (row !== undefined) return row
  return (await readable(db, template, email)) === undefined ? refused("missing") : refused("owner")
}

export async function getTemplate(db: Sql, parsed: { readonly template: string }, email: string) {
  const row = await readable(db, parsed.template, email)
  return row === undefined ? refused("missing") : ({ ok: true, template: templateSummary(row, email) } as const)
}

export async function templateOfDeck(db: Sql, parsed: { readonly deck: DeckId }, email: string) {
  const row = (await db.query<TemplateRow>(ofDeckSql, [parsed.deck, email])).rows[0]
  return row === undefined ? refused("missing") : ({ ok: true, template: templateSummary(row, email) } as const)
}

export type TemplateRedaction = {
  readonly doom: doom.Doom
  readonly name: string
  readonly tags: readonly string[]
  readonly slideOutline: readonly string[]
}

export type RedactTemplate = (
  source: doom.Doom,
  keepImages: boolean,
  email: string,
) => Promise<TemplateRedaction | "limit">

export async function makeTemplate(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly keepImages: boolean },
  email: string,
  made: {
    readonly store: OriginalStore | undefined
    readonly mint: () => string
    readonly people: PeopleOf
    readonly redact: RedactTemplate
    readonly room?: () => Promise<boolean>
  },
) {
  const opened = await openDoom(db, { deck: parsed.deck, onces: [] }, email)
  if (!opened.ok) return refused("missing")
  if (opened.role !== "owner") return refused("owner")
  const source = doom.readFold(opened.fold)
  if (source === undefined) return refused("payload")
  const redaction = await made.redact(source, parsed.keepImages, email)
  if (redaction === "limit") return refused("limit")
  const author = (await made.people([email])).get(email)
  const template = made.mint()
  const cloned = await cloneDeck(
    db,
    made.store,
    { fold: redaction.doom, media: async (assets) => (await db.query<Held>(deckMediaSql, [parsed.deck, assets])).rows },
    { deck: made.mint() as DeckId, email, ...(made.room === undefined ? {} : { room: made.room }) },
    {
      made: {
        id: template,
        author_name: author?.name ?? "",
        author_handle: author?.handle ?? "",
        name: [...redaction.name].slice(0, templateLimits.name).join(""),
        tags: redaction.tags.slice(0, templateLimits.tags),
        slide_count: doom.slidesOf(redaction.doom).length,
        slide_outline: redaction.slideOutline,
      },
    },
  )
  return cloned.ok ? getTemplate(db, { template }, email) : cloned
}

export async function listTemplates(
  db: Sql,
  parsed: { readonly scope: TemplateScope; readonly after?: string | undefined; readonly limit?: number | undefined },
  email: string,
) {
  const limit = parsed.limit ?? templateLimits.page
  if (parsed.after !== undefined) {
    const cursor = await db.query(cursorOf(parsed.scope), [email, parsed.after])
    if (cursor.rows.length === 0) return refused("field")
  }
  const { rows } = await db.query<ListedRow>(listSql(parsed.scope), [email, parsed.after ?? null, limit])
  const last = rows.at(-1)
  return {
    ok: true,
    templates: rows.map((row) => listedSummary(row, email)),
    ...(rows.length === limit && last !== undefined ? { next: last.id } : {}),
  } as const
}

export async function findTemplates(
  db: Sql,
  asked: { readonly query: string | undefined; readonly scope: AgentTemplateScope; readonly limit: number },
  email: string,
) {
  const pattern = asked.query === undefined ? null : likePattern(asked.query)
  const { rows } = await db.query<TemplateRow>(findSql(asked.scope), [email, pattern, asked.limit])
  return { ok: true, templates: rows.map((row) => templateSummary(row, email)) } as const
}

export async function setTemplateVisibility(
  db: Sql,
  parsed: { readonly template: string; readonly visibility: TemplateVisibility },
  email: string,
) {
  const row = await owned(db, parsed.template, email)
  if ("ok" in row) return row
  await db.query("update deck.template set visibility = $3 where id = $1 and owner = $2", [
    parsed.template,
    email,
    parsed.visibility,
  ])
  return getTemplate(db, parsed, email)
}

export async function templatePeople(db: Sql, parsed: { readonly template: string }, email: string, people: PeopleOf) {
  const row = await owned(db, parsed.template, email)
  if ("ok" in row) return row
  const { rows } = await db.query<{ email: string; invited_at: Date }>(
    "select email, invited_at from deck.template_share where template_id = $1 order by invited_at, email",
    [parsed.template],
  )
  const known = await people([row.owner, ...rows.map((share) => share.email)])
  return {
    ok: true,
    template: parsed.template,
    people: [
      { role: "owner" as const, name: known.get(row.owner)?.name ?? null, email: row.owner },
      ...rows.map((share) => ({
        role: "can-use" as const,
        name: known.get(share.email)?.name ?? null,
        email: share.email,
        invitedAt: share.invited_at.toISOString(),
      })),
    ],
  } as const
}

export async function shareTemplate(
  db: Sql,
  parsed: { readonly template: string; readonly email: string },
  email: string,
  people: PeopleOf,
  tell: Tell,
) {
  const row = await owned(db, parsed.template, email)
  if ("ok" in row) return row
  if (parsed.email === email) return refused("field")
  const placed = await withLock(db, `template-share:${parsed.template}`, (client) =>
    client.query<{ fresh: boolean }>(
      `insert into deck.template_share (template_id, email)
      select $1, $2 where (select count(*) from deck.template_share where template_id = $1) < $3
        or exists (select 1 from deck.template_share where template_id = $1 and email = $2)
      on conflict (template_id, email) do update set email = excluded.email
      returning email, xmax = 0 as fresh`,
      [parsed.template, parsed.email, templateLimits.people],
    ),
  )
  const placedRow = placed.rows[0]
  if (placedRow === undefined) return refused("limit")
  const answer = await templatePeople(db, parsed, email, people)
  if (!placedRow.fresh || !answer.ok) return answer
  const invite = { kind: "template", id: parsed.template, by: row.author_name, name: row.name } as const
  return { ...answer, ...(await inviteOnce(db, email, parsed.email, invite, tell)) }
}

export async function unshareTemplate(
  db: Sql,
  parsed: { readonly template: string; readonly email: string },
  email: string,
  people: PeopleOf,
) {
  const row = await owned(db, parsed.template, email)
  if ("ok" in row) return row
  await db.query("delete from deck.template_share where template_id = $1 and email = $2", [
    parsed.template,
    parsed.email,
  ])
  return templatePeople(db, parsed, email, people)
}

const outlineChars = 120

function slideTitle(fold: doom.Doom, slide: doom.Node): string {
  const titled = doom
    .descendantsOf(fold, slide.id)
    .find((node) => doom.propOf(node, "role") === "title" && doom.propOf(node, "text") !== undefined)
  const chars = doom.propOf(titled, "text")?.chars ?? doom.propOf(slide, "name") ?? ""
  return [...chars.replace(/\s+/g, " ").trim()].slice(0, outlineChars).join("")
}

function themeSummaryOf(fold: doom.Doom) {
  try {
    const look = doom.deckOf(fold)
    const style = styleOf(look.theme)?.style.name
    return {
      fonts: look.theme.fonts,
      colors: look.theme.colors,
      size: look.size,
      ...(style === undefined ? {} : { style }),
    }
  } catch {
    return {}
  }
}

export async function publishTemplate(
  db: Sql,
  parsed: {
    readonly template: string
    readonly name?: string | undefined
    readonly description?: string | undefined
    readonly tags?: readonly string[] | undefined
    readonly visibility?: TemplateVisibility | undefined
  },
  email: string,
  people: PeopleOf,
  store: OriginalStore | undefined,
) {
  const row = await owned(db, parsed.template, email)
  if ("ok" in row) return row
  const opened =
    row.deck === null
      ? undefined
      : (await db.query<{ owner: string; rev: number; trashed: boolean; fold: unknown }>(openSql, [row.deck])).rows[0]
  if (row.deck === null || opened === undefined || opened.trashed) return refused("deck")
  if (opened.owner !== row.owner) return refused("owner")
  const source = doom.readFold(opened.fold)
  const clean = source === undefined ? undefined : cleanFold(source)
  if (clean === undefined) return refused("payload")
  const slides = doom.slidesOf(clean)
  const first = slides[0]
  const preview =
    first === undefined
      ? undefined
      : doom.applyEdit(doom.emptyDoom, { ...doom.slideClone(clean, first.id), rev: doom.rev(1) })
  if (preview === undefined || doom.isRefusal(preview)) return refused("payload")
  const author = (await people([email])).get(email)
  const sources = (await db.query<Held>(sourcesSql, [row.deck, [...doom.imageAssets(clean)], parsed.template])).rows
  const copied = await copyObjects(db, store, sources, (sha) => templateKey(parsed.template, sha), email)
  if (!Array.isArray(copied)) return copied as Refused
  const landed = await db.query(publishSql, [
    parsed.template,
    email,
    parsed.name ?? null,
    parsed.description ?? null,
    parsed.tags ?? null,
    author?.name ?? null,
    author?.handle ?? null,
    JSON.stringify(doom.foldToJson(clean)),
    JSON.stringify(doom.foldToJson(preview)),
    opened.rev,
    slides.length,
    JSON.stringify(slides.map((slide) => slideTitle(clean, slide))),
    JSON.stringify(themeSummaryOf(clean)),
    JSON.stringify(copied),
    parsed.visibility ?? null,
    [...doom.imageAssets(clean)],
  ])
  if (landed.rows.length === 0) {
    await dropCopies(db, copied, email)
    return refused("owner")
  }
  return getTemplate(db, parsed, email)
}

export async function useTemplate(
  db: Sql,
  parsed: { readonly template: string; readonly name?: string | undefined },
  email: string,
  store: OriginalStore | undefined,
  mint: () => string,
  room?: () => Promise<boolean>,
) {
  const { rows } = await db.query<{ fold: unknown }>(
    `select t.published_fold as fold from deck.template t
    where t.id = $1 and deck.can_read_template(t.id, $2) and t.published_fold is not null`,
    [parsed.template, email],
  )
  const found = rows[0]
  const fold = found === undefined ? undefined : doom.readFold(found.fold)
  if (found === undefined || fold === undefined) return refused("missing")
  const media = async (assets: readonly string[]) =>
    (await db.query<Held>(templateMediaSql, [parsed.template, assets])).rows
  return cloneDeck(
    db,
    store,
    { fold, media },
    { deck: mint() as DeckId, email, name: parsed.name, ...(room === undefined ? {} : { room }) },
    { used: parsed.template },
  )
}

const shown = { preview_fold: previewFold, published_fold: "t.published_fold" } as const

const foldSql = (column: "preview_fold" | "published_fold") => `
select ${shown[column]} as fold from deck.template t
where t.id = $1 and deck.can_read_template(t.id, $2) and t.${column} is not null`

async function shownFold(db: Sql, column: "preview_fold" | "published_fold", template: string, email: string) {
  const { rows } = await db.query<{ fold: unknown }>(foldSql(column), [template, email])
  const fold = rows[0]?.fold as { readonly rev?: unknown } | undefined
  return fold === undefined ? refused("missing") : ({ ok: true, template, rev: Number(fold.rev), fold } as const)
}

export async function previewTemplate(db: Sql, parsed: { readonly template: string }, email: string) {
  return shownFold(db, "preview_fold", parsed.template, email)
}

export async function publishedTemplate(db: Sql, parsed: { readonly template: string }, email: string) {
  return shownFold(db, "published_fold", parsed.template, email)
}

export async function creatorTemplates(db: Sql, owner: string, viewer: string) {
  const { rows } = await db.query<ListedRow>(creatorSql, [owner])
  return {
    templates: rows.map((row) => listedSummary(row, viewer)),
    uses: rows.reduce((total, row) => total + row.use_count, 0),
  }
}

export async function renameAuthor(db: Sql, owner: string, author: { readonly name: string; readonly handle: string }) {
  await db.query("update deck.template set author_name = $2, author_handle = $3 where owner = $1", [
    owner,
    author.name,
    author.handle,
  ])
}

const templateMediaReadSql = `
select m.key from deck.template_media m
join deck.template t on t.id = m.template_id
where m.template_id = $1 and m.sha256 = $2 and t.published_fold is not null and deck.can_read_template(t.id, $3)`

export async function templateMediaBytes(
  db: Sql,
  parsed: { readonly template: string; readonly sha256: string },
  email: string,
  store: OriginalStore | undefined,
): Promise<Uint8Array | undefined> {
  if (store === undefined) return undefined
  const key = (await db.query<{ key: string }>(templateMediaReadSql, [parsed.template, parsed.sha256, email])).rows[0]
    ?.key
  return key === undefined ? undefined : shownMedia(namedBytes(await store.read(key), parsed.sha256))
}
