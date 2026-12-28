import {
  productDefaults,
  readableFrom,
  templateLimits,
  type AgentTemplateScope,
  type DeckId,
  type StoredPicture,
  type TemplateScope,
  type TemplateVisibility,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { styleOf } from "@airdesign/taste"

import type { OriginalStore } from "../platform/original-store.js"
import { type Sql, withLock } from "../platform/pool.js"
import { type Held, cleanFold, cloneDeck, copiedBytes, copyObjects, dropCopies, mediaOf } from "./deck-clone.js"
import { deckMedia } from "./deck-media.js"
import { type PeopleOf, type Tell, inviteOnce } from "./deck-share.js"
import { openDoom, openSql } from "./doom-deck.js"
import { withRoom } from "./deck-room.js"
import { storedBytes } from "./streamed-open.js"
import type { RedactTemplate } from "./redact-template.js"
import {
  columns,
  creatorSql,
  cursorOf,
  findSql,
  likePattern,
  listSql,
  previewFold,
  productsSql,
} from "./template-list-sql.js"
import { slideTitle } from "./template-slide-title.js"
import { firstTooLarge, shownTooLarge } from "./template-pictures.js"

export { useTemplate } from "./template-use.js"

type Refused = {
  readonly ok: false
  readonly refusal:
    | "missing"
    | "owner"
    | "field"
    | "limit"
    | "deck"
    | "payload"
    | "storage"
    | "pictures"
    | "nested"
    | "large"
}
const turn = () => new Promise<void>((resolve) => setImmediate(resolve))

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
  readonly product: doom.Product
  readonly use_count: number
  readonly published_rev: number | null
  readonly published_at: Date | null
  readonly rev: number | null
}

type ListedRow = TemplateRow & { readonly preview_fold: unknown }

const readableSql = `
select ${columns} from deck.template t
where t.id = $1 and deck.can_read_template(t.id, $2) and (t.owner = $2 or t.published_fold is not null)`

const ofDeckSql = `select ${columns} from deck.template t where t.deck = $1 and deck.deck_role(t.deck, $2) is not null`

const ownedSql = `select ${columns} from deck.template t where t.id = $1 and t.owner = $2`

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
  insert into deck.template_media (template_id, sha256, key, bytes, view_bytes, film)
  select published.id, m.sha256, m.key, m.bytes, m.views, m.film
  from published, jsonb_to_recordset($14::jsonb) as m(sha256 text, key text, bytes integer, views bigint, film jsonb)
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
select m.sha256, m.key, m.bytes, m.film from deck.media m
where m.deck = $1 and m.sha256 = any($2::text[])
  and not exists (select 1 from deck.template_media kept where kept.template_id = $3 and kept.sha256 = m.sha256)`

const templateKey = (template: string, sha256: StoredPicture) => `templates/${template}/${sha256}`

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
    product: row.product,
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
  return row === undefined
    ? refused("missing")
    : ({ ok: true, template: templateSummary(row, email), ...readableFrom(row.product) } as const)
}

export async function templateOfDeck(db: Sql, parsed: { readonly deck: DeckId }, email: string) {
  const row = (await db.query<TemplateRow>(ofDeckSql, [parsed.deck, email])).rows[0]
  return row === undefined
    ? refused("missing")
    : ({ ok: true, template: templateSummary(row, email), ...readableFrom(row.product) } as const)
}

export async function makeTemplate(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly keepImages: boolean | undefined },
  email: string,
  made: {
    readonly store: OriginalStore | undefined
    readonly mint: () => string
    readonly people: PeopleOf
    readonly redact: RedactTemplate
    readonly room?: (bytes: number) => Promise<boolean>
  },
) {
  const size = await storedBytes(db, parsed.deck)
  if (size > doom.limits.deckBytes) return refused("large")
  return withRoom(3 * size, async () => {
    const opened = await openDoom(db, { deck: parsed.deck, onces: [] }, email)
    if (!opened.ok) return refused("missing")
    if (opened.role !== "owner") return refused("owner")
    const source = doom.readFold(opened.fold)
    if (source === undefined) return refused("payload")
    if (doom.deepestLayer(source) > doom.limits.depth) return refused("nested")
    const redaction = await made.redact(
      source,
      parsed.keepImages ?? productDefaults[doom.deckProduct(source)].templateImages,
      email,
    )
    if (redaction === "limit") return refused("limit")
    if ("refusal" in redaction) return { ok: false, refusal: "allowance", resets: redaction.resets } as const
    const author = (await made.people([email])).get(email)
    const template = made.mint()
    const cloned = await cloneDeck(
      db,
      made.store,
      {
        fold: redaction.doom,
        media: mediaOf(db, parsed.deck),
      },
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
  })
}

export async function listTemplates(
  db: Sql,
  parsed: {
    readonly scope: TemplateScope
    readonly product?: doom.Product | undefined
    readonly after?: string | undefined
    readonly limit?: number | undefined
  },
  email: string,
  reads: readonly doom.Product[],
) {
  const limit = parsed.limit ?? templateLimits.page
  if (parsed.after !== undefined) {
    const cursor = await db.query(cursorOf(parsed.scope), [email, parsed.after])
    if (cursor.rows.length === 0) return refused("field")
  }
  const asked = [email, parsed.after ?? null, limit, parsed.product ?? null, reads]
  const { rows } = await db.query<ListedRow>(listSql(parsed.scope), asked)
  const held = await db.query<Pick<TemplateRow, "product">>(productsSql(parsed.scope), [email, reads])
  const holds = new Set(held.rows.map(({ product }) => product))
  const last = rows.at(-1)
  return {
    ok: true,
    templates: rows.map((row) => listedSummary(row, email)),
    products: doom.products.filter((product) => holds.has(product)),
    ...(rows.length === limit && last !== undefined ? { next: last.id } : {}),
  } as const
}

export async function findTemplates(
  db: Sql,
  asked: {
    readonly query: string | undefined
    readonly scope: AgentTemplateScope
    readonly product: doom.Product | undefined
    readonly limit: number
  },
  email: string,
) {
  const pattern = asked.query === undefined ? null : likePattern(asked.query)
  const { rows } = await db.query<TemplateRow>(findSql(asked.scope), [
    email,
    pattern,
    asked.limit,
    asked.product ?? null,
  ])
  return { ok: true, templates: rows.map((row) => templateSummary(row, email)) } as const
}

export async function setTemplateVisibility(
  db: Sql,
  parsed: { readonly template: string; readonly visibility: TemplateVisibility },
  email: string,
  store: OriginalStore | undefined,
  stores: number,
) {
  const row = await owned(db, parsed.template, email)
  if ("ok" in row) return row
  if (parsed.visibility === "community" && (await shownTooLarge(db, parsed.template, email, store, stores)))
    return refused("pictures")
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
  const { author_name: by, name, product } = row
  const invite = { kind: "template", id: parsed.template, by, name, product } as const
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

function themeSummaryOf(fold: doom.Doom) {
  try {
    const look = doom.deckOf(fold)
    const style = styleOf(look.theme)?.style.name
    return {
      fonts: look.theme.fonts,
      colors: look.theme.colors,
      size: { w: look.size.w, h: look.size.h },
      ...(style === undefined ? {} : { style }),
    }
  } catch {
    return {}
  }
}

const firstSlide = (view: doom.Doom, slide: doom.NodeId): doom.Edit =>
  doom.deckProduct(view) === "motion"
    ? doom.liveClone(doom.clipping({ view, roots: [slide] }))
    : doom.slideClone(view, slide)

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
  room?: (bytes: number) => Promise<boolean>,
) {
  const row = await owned(db, parsed.template, email)
  if ("ok" in row) return row
  const size = row.deck === null ? 0 : await storedBytes(db, row.deck)
  if (size > doom.limits.deckBytes) return refused("large")
  return withRoom(3 * size, async () => {
    const opened =
      row.deck === null
        ? undefined
        : (await db.query<{ owner: string; rev: number; trashed: boolean; fold: unknown }>(openSql, [row.deck])).rows[0]
    if (row.deck === null || opened === undefined || opened.trashed) return refused("deck")
    if (opened.owner !== row.owner) return refused("owner")
    const source = doom.readFold(opened.fold)
    await turn()
    const clean = source === undefined ? undefined : cleanFold(source)
    if (clean === undefined) return refused("payload")
    await turn()
    const slides = doom.slidesOf(clean)
    const first = slides[0]
    const preview =
      first === undefined
        ? undefined
        : doom.applyEdit(doom.emptyDoom, { ...firstSlide(clean, first.id), rev: doom.rev(1) })
    if (preview === undefined || doom.isRefusal(preview)) return refused("payload")
    if (await firstTooLarge(db, row.deck, preview, store)) return refused("pictures")
    const author = (await people([email])).get(email)
    const sources = (await db.query<Held>(sourcesSql, [row.deck, [...deckMedia(clean)], parsed.template])).rows
    const copied = await copyObjects(db, store, sources, (sha) => templateKey(parsed.template, sha), email)
    if (!Array.isArray(copied)) return copied as Refused
    if (room !== undefined && copied.length > 0 && !(await room(copiedBytes(copied)))) {
      await dropCopies(db, copied, email)
      return refused("limit")
    }
    const folded = JSON.stringify(doom.foldToJson(clean))
    await turn()
    const landed = await db.query(publishSql, [
      parsed.template,
      email,
      parsed.name ?? null,
      parsed.description ?? null,
      parsed.tags ?? null,
      author?.name ?? null,
      author?.handle ?? null,
      folded,
      JSON.stringify(doom.foldToJson(preview)),
      opened.rev,
      slides.length,
      JSON.stringify(slides.map((slide) => slideTitle(clean, slide))),
      JSON.stringify(themeSummaryOf(clean)),
      JSON.stringify(copied),
      parsed.visibility ?? null,
      [...deckMedia(clean)],
    ])
    if (landed.rows.length === 0) {
      await dropCopies(db, copied, email)
      return refused("owner")
    }
    return getTemplate(db, parsed, email)
  })
}

const shown = { preview_fold: previewFold, published_fold: "t.published_fold" } as const

const foldSql = (column: "preview_fold" | "published_fold") => `
select ${shown[column]} as fold, t.product from deck.template t
where t.id = $1 and deck.can_read_template(t.id, $2) and t.${column} is not null`

async function shownFold(db: Sql, column: "preview_fold" | "published_fold", template: string, email: string) {
  const { rows } = await db.query<{ fold: unknown; product: doom.Product }>(foldSql(column), [template, email])
  const found = rows[0]
  if (found === undefined) return refused("missing")
  const { rev } = found.fold as { readonly rev?: unknown }
  return { ok: true, template, rev: Number(rev), fold: found.fold, ...readableFrom(found.product) } as const
}

export async function previewTemplate(db: Sql, parsed: { readonly template: string }, email: string) {
  return shownFold(db, "preview_fold", parsed.template, email)
}

export async function publishedTemplate(db: Sql, parsed: { readonly template: string }, email: string) {
  return shownFold(db, "published_fold", parsed.template, email)
}

export async function creatorTemplates(db: Sql, owner: string, viewer: string, reads: readonly doom.Product[]) {
  const { rows } = await db.query<ListedRow>(creatorSql, [owner, reads])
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
