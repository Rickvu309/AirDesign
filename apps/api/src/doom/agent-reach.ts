import { createHash } from "node:crypto"

import type { DeckHost } from "@airdesign/agent"
import type { DeckId, person } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste"

import type { Sql } from "../platform/pool.js"
import { titleMatcher } from "./title-match.js"

export const reachCaps = { readsPerChat: 200, readsPerAccount: 2_000, titles: 5_000, matched: 200 } as const

const shownName = 60
const namedSources = 3
const allowCap = 2_100
const nameSpare = 2

type Crossing = Awaited<ReturnType<NonNullable<DeckHost["crossing"]>>>

export type Reach = {
  readonly scope: string
  readonly asks: boolean
  readonly email: string
  readonly started: number | undefined
  readonly typed: string
  readonly allowed: ReadonlySet<string>
}

const hashed = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 32)

export const wordsOf = (text: string) =>
  ` ${text
    .normalize("NFKC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== "")
    .join(" ")} `

export function reachOf(
  caller: { readonly aira: boolean; readonly agent: string; readonly email: string; readonly connected?: number },
  said: ReturnType<typeof person.said> | undefined,
): Reach {
  const conversation = caller.aira ? said?.conversation : undefined
  return {
    scope: conversation === undefined ? caller.agent : hashed(`${caller.agent}\n${conversation}`),
    asks: caller.aira,
    email: caller.email,
    started: caller.aira ? (conversation === undefined ? undefined : said?.started) : caller.connected,
    typed: caller.aira ? wordsOf(said?.words ?? "") : " ",
    allowed: new Set(caller.aira ? (said?.allowed ?? []).flatMap(allowances) : []),
  }
}

function allowances(item: string): readonly string[] {
  const [kind, from, to, ...rest] = item.split(":")
  if (kind !== "copy" || from === undefined || to === undefined || rest.length > 0) return [item]
  return from.split(",").map((each) => `copy:${each}:${to}`)
}

type Scope = { readonly lost: boolean; readonly listed: boolean; readonly templates: boolean }

const scopeSql = `
insert into deck.agent_scope as kept (scope, account, lost, touched)
values ($1, $2, coalesce($3::timestamptz < (select since from deck.agent_reach), true), now())
on conflict (scope) do update set touched = now()
returning lost, listed, templates`

async function scopeOf(db: Sql, reach: Reach): Promise<Scope> {
  const started = reach.started === undefined ? null : new Date(reach.started)
  const { rows } = await db.query<Scope>(scopeSql, [reach.scope, reach.email, started])
  return rows[0] ?? { lost: true, listed: false, templates: false }
}

const lose = (db: Sql, scope: string) => db.query("update deck.agent_scope set lost = true where scope = $1", [scope])

async function evictOldest(db: Sql, reach: Reach): Promise<void> {
  for (;;) {
    const { rows } = await db.query<{ held: number }>(
      `select count(*)::int as held from deck.agent_read r join deck.agent_scope s on s.scope = r.scope
       where s.account = $1`,
      [reach.email],
    )
    if ((rows[0]?.held ?? 0) <= reachCaps.readsPerAccount) return
    const oldest = await db.query<{ scope: string }>(
      `update deck.agent_scope set lost = true where scope = (
         select s.scope from deck.agent_scope s
         where s.account = $1 and s.scope <> $2 and exists (select 1 from deck.agent_read r where r.scope = s.scope)
         order by s.touched, s.scope limit 1)
       returning scope`,
      [reach.email, reach.scope],
    )
    const scope = oldest.rows[0]?.scope ?? reach.scope
    await db.query("delete from deck.agent_read where scope = $1", [scope])
    if (scope === reach.scope) {
      await lose(db, scope)
      return
    }
  }
}

export async function noteRead(
  db: Sql,
  reach: Reach,
  decks: readonly string[],
  whole: boolean,
  made = false,
): Promise<void> {
  const scope = await scopeOf(db, reach)
  if (!whole) {
    if (!scope.listed && decks.length > 0)
      await db.query("update deck.agent_scope set listed = true where scope = $1", [reach.scope])
    return
  }
  if (scope.lost || decks.length === 0) return
  const { rows } = await db.query<{ held: number; fresh: string[] }>(
    `select (select count(*)::int from deck.agent_read where scope = $1) as held,
       array(select id from deck.doom where id = any($2::text[])
         and not exists (select 1 from deck.agent_read r where r.scope = $1 and r.deck = id)) as fresh`,
    [reach.scope, decks],
  )
  const { held = 0, fresh = [] } = rows[0] ?? {}
  if (fresh.length === 0) return
  if (held + fresh.length > reachCaps.readsPerChat) {
    await lose(db, reach.scope)
    await db.query("delete from deck.agent_read where scope = $1", [reach.scope])
    return
  }
  await db.query(
    "insert into deck.agent_read (scope, deck, made) select $1, unnest($2::text[]), $3 on conflict do nothing",
    [reach.scope, fresh, made],
  )
  await evictOldest(db, reach)
}

export async function noteTemplates(db: Sql, reach: Reach): Promise<void> {
  const scope = await scopeOf(db, reach)
  if (!scope.templates) await db.query("update deck.agent_scope set templates = true where scope = $1", [reach.scope])
}

type Title = { readonly id: string; readonly name: string; readonly template: boolean }

const titlesSql = `
select id, name, false as template from deck.doom
where $3::boolean and owner = $1 and trashed is null and id <> $2
union all
select t.deck, t.name, true from deck.template t
where $4::boolean and t.deck is not null and t.deck <> $2 and t.visibility = 'restricted'
  and (t.owner = $1 or exists (select 1 from deck.template_share s where s.template_id = t.id and s.email = $1))
limit $5`

export const audienceSql = `
with tr as (
  select d.owner as who from deck.doom d where d.id = $2
  union select s.email from deck.deck_share s where s.deck_id = $2
  union select ts.email from deck.template t join deck.template_share ts on ts.template_id = t.id where t.deck = $2
), people as (
  select coalesce(array_agg(who), '{}') as who, count(*) as n from tr
), src as (
  select deck from (select deck from deck.agent_read where scope = $1 and deck <> $2 and not made limit $5) kept
  union select id from unnest($4::text[]) as c(id) where id <> $2
), target as (
  select d.name,
    (d.link_access = 'everyone' or d.present_token is not null or exists (
      select 1 from deck.template t where t.deck = d.id and t.visibility in ('everyone', 'community'))) as open,
    (select count(*) from tr where tr.who <> $3)::int as readers
  from deck.doom d where d.id = $2
)
select target.name, target.open, target.readers,
  (select count(*) from deck.agent_read where scope = $1) > $5 as over,
  exists (select 1 from deck.agent_read r where r.scope = $1
    and not exists (select 1 from deck.doom g where g.id = r.deck)) as gone, (
  select coalesce(json_agg(json_build_object('deck', s.deck, 'name', sd.name, 'readers', (
    select count(*) from (
      select sd.owner as who
      union select x.email from deck.deck_share x where x.deck_id = s.deck
      union select y.email from deck.template_share y where y.template_id = st.id
    ) r where r.who <> $3)::int)), '[]')
  from src s join deck.doom sd on sd.id = s.deck left join deck.template st on st.deck = s.deck
  where not (sd.link_access = 'everyone' or sd.present_token is not null
      or coalesce(st.visibility in ('everyone', 'community'), false))
    and (target.open or (
      select count(*) from (
        select sd.owner as who where sd.owner = any(people.who)
        union select x.email from deck.deck_share x where x.deck_id = s.deck and x.email = any(people.who)
        union select y.email from deck.template_share y where y.template_id = st.id and y.email = any(people.who)
      ) kept) < people.n)
) as narrower
from target, people`

type Audience = {
  readonly over: boolean
  readonly gone: boolean
  readonly name: string
  readonly open: boolean
  readonly readers: number
  readonly narrower: readonly { readonly deck: string; readonly name: string; readonly readers: number }[]
}

const shown = (name: string) => {
  const marks = [...name.trim()]
  return quote(marks.length <= shownName ? name : `${marks.slice(0, shownName).join("").trimEnd()}…`)
}

function stringsOf(value: unknown, into: string[]): string[] {
  if (typeof value === "string") into.push(value)
  else if (Array.isArray(value)) for (const each of value) stringsOf(each, into)
  else if (typeof value === "object" && value !== null) for (const each of Object.values(value)) stringsOf(each, into)
  return into
}

export function matchedTitles<Named extends { readonly name: string }>(
  titles: readonly Named[],
  written: string,
  typed: string,
): { readonly matched: readonly Named[]; readonly steps: number } {
  const words = titles.map(({ name }) => wordsOf(name).trim().split(" "))
  const find = titleMatcher(words)
  const inWritten = find(written.trim().split(" "))
  const inTyped = find(typed.trim().split(" "))
  return {
    matched: titles.filter((_, at) => words[at]!.length >= 2 && inWritten.found.has(at) && !inTyped.found.has(at)),
    steps: inWritten.steps + inTyped.steps,
  }
}

export const targetNameSql = "select name from deck.doom where id = $1"

async function unseenTitles(db: Sql, target: DeckId, matched: readonly Title[]): Promise<readonly Title[]> {
  if (matched.length === 0) return matched
  const { rows } = await db.query<{ name: string }>(targetNameSql, [target])
  const named = wordsOf(rows[0]?.name ?? "")
  return matched.filter(({ name }) => !carried(named, wordsOf(name)))
}

function carried(name: string, title: string): boolean {
  if (!name.startsWith(title)) return false
  return (
    name
      .slice(title.length)
      .split(" ")
      .filter((word) => word !== "").length <= nameSpare
  )
}

type Source = {
  readonly deck: string | null
  readonly name: string
  readonly template: boolean
  readonly readers: number
}

function allowedAtOnce(pending: readonly Source[], target: DeckId): readonly Source[] {
  let length = `copy:${target}`.length
  const covered: Source[] = []
  for (const source of pending) {
    length += (source.deck ?? "earlier").length + 1
    if (covered.length > 0 && length > allowCap) break
    covered.push(source)
  }
  return covered
}

export async function crossing(db: Sql, reach: Reach, target: DeckId, edit: doom.Edit): Promise<Crossing> {
  const scope = await scopeOf(db, reach)
  const titled = !scope.lost && (scope.listed || scope.templates)
  const written = titled
    ? wordsOf(
        stringsOf(
          edit.writes.map((write) => write.value),
          [],
        ).join("\n"),
      )
    : " "
  const titles =
    titled && written.trim() !== ""
      ? (await db.query<Title>(titlesSql, [reach.email, target, scope.listed, scope.templates, reachCaps.titles + 1]))
          .rows
      : []
  const matched = await unseenTitles(db, target, matchedTitles(titles, written, reach.typed).matched)
  const lost = scope.lost || titles.length > reachCaps.titles || matched.length > reachCaps.matched
  const { rows } = await db.query<Audience>(audienceSql, [
    reach.scope,
    target,
    reach.email,
    lost ? [] : matched.map(({ id }) => id),
    reachCaps.readsPerChat,
  ])
  const audience = rows[0]
  if (audience === undefined || (!audience.open && audience.readers === 0)) return {}
  const named = new Map(matched.map((title) => [title.id, title]))
  const sources: readonly Source[] =
    lost || audience.over || audience.gone
      ? [{ deck: null, name: "", template: false, readers: 0 }]
      : audience.narrower.map((row) => ({
          deck: row.deck,
          name: named.get(row.deck)?.name ?? row.name,
          template: named.get(row.deck)?.template === true,
          readers: row.readers,
        }))
  const [first] = sources
  if (first === undefined) return {}
  const allowOf = (source: Source) => `copy:${source.deck ?? "earlier"}:${target}`
  const readers = audience.open ? null : audience.readers
  const held = reach.asks
    ? allowedAtOnce(
        sources.filter((source) => !reach.allowed.has(allowOf(source))),
        target,
      )
    : []
  const [one, ...rest] = held
  if (one !== undefined)
    return {
      hold: {
        kind: "copy",
        from: one.deck === null ? null : shown(one.name),
        template: one.template,
        fromReaders: one.readers,
        to: shown(audience.name),
        readers,
        allow: allowOf(one),
        also: rest.slice(0, namedSources - 1).map((source) => ({
          from: shown(source.name),
          template: source.template,
          fromReaders: source.readers,
        })),
        more: Math.max(0, held.length - namedSources),
        allowAll: `copy:${held.map((source) => source.deck ?? "earlier").join(",")}:${target}`,
      },
    }
  const run = edit.author.kind === "agent" ? edit.author.run : undefined
  if (run === undefined) return {}
  return {
    mark: async () => {
      await db.query(
        `insert into deck.agent_run_read (deck, run, account, source, template, readers)
         values ($1, $2, $3, $4, $5, $6) on conflict (deck, run) do nothing`,
        [target, run, reach.email, first.deck, first.template, readers],
      )
    },
  }
}

type RunRead = { readonly from: string | null; readonly template: boolean; readonly readers: number | null }

export async function runReads(
  db: Sql,
  deck: DeckId,
  email: string,
  runs: readonly string[],
): Promise<Readonly<Record<string, RunRead>>> {
  if (runs.length === 0) return {}
  const { rows } = await db.query<{ run: string; name: string | null; template: boolean; readers: number | null }>(
    `select r.run, coalesce(t.name, d.name) as name, r.template, r.readers from deck.agent_run_read r
     left join deck.doom d on d.id = r.source
     left join deck.template t on r.template and t.deck = r.source
     where r.deck = $1 and r.account = $2 and r.run = any($3::text[])`,
    [deck, email, runs],
  )
  return Object.fromEntries(
    rows.map(({ run, name, template, readers }) => [
      run,
      { from: name === null ? null : shown(name), template, readers },
    ]),
  )
}
