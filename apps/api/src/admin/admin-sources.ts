import { exportFormats, type ExportFormat } from "@airdesign/catalog"
import type {
  AdminConversations,
  AdminPeriod,
  AdminProduct,
  AdminSentryIssues,
  AdminShipping,
  AdminSource,
  AdminStorageData,
  AdminTimelineEntry,
  AdminVisits,
} from "@airdesign/catalog"

import {
  asked,
  iso,
  kept,
  link,
  record,
  rows,
  shownWords,
  text,
  whole,
  type Json,
  type SourceDesk,
} from "./admin-ask.js"
import { periodOf } from "./admin-figures.js"
import { gathered } from "./gathered.js"

const fresh = 7 * 86_400_000
const shown = 5
const personIssues = 10

const sentryNames = ["SENTRY_READ_TOKEN", "SENTRY_ORG", "SENTRY_PROJECTS"]
export const posthogNames = ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"]
export const githubNames = ["GITHUB_REPO"]
const intercomNames = ["INTERCOM_ACCESS_TOKEN"]
const linearNames = [
  "LINEAR_API_KEY",
  "LINEAR_TEAM_ID",
  "LINEAR_TRIAGE_STATE_ID",
  "LINEAR_FEEDBACK_LABEL_ID",
  "LINEAR_AGENT_LABEL_ID",
]

type SentryIssue = Omit<AdminSentryIssues["issues"][number], "fresh"> & { readonly first: string }

async function readSentry(desk: SourceDesk, query: string): Promise<{ data: SentryIssue[]; link: string }> {
  const sentry = desk.settings.sentry
  if (sentry === undefined) throw new Error("off")
  const found = await Promise.all(
    sentry.projects.map(async (project) => {
      const url = new URL(
        `https://sentry.io/api/0/projects/${encodeURIComponent(sentry.org)}/${encodeURIComponent(project)}/issues/`,
      )
      url.searchParams.set("query", query)
      url.searchParams.set("limit", "100")
      const { json } = await asked(desk, url.href, { headers: { authorization: `Bearer ${sentry.token}` } })
      return rows(json).map((raw) => ({ raw: record(raw), project }))
    }),
  )
  const issues = found
    .flat()
    .map(({ raw, project }) => ({
      title: shownWords(raw.title, "Untitled issue"),
      where: shownWords(raw.culprit),
      project: text(record(raw.project).slug, project).slice(0, 120),
      events: whole(raw.count),
      people: whole(raw.userCount),
      first: iso(raw.firstSeen),
      seen: iso(raw.lastSeen),
      link: link(raw.permalink),
    }))
    .sort((a, b) => b.events - a.events)
  const page = new URL(`https://${encodeURIComponent(sentry.org)}.sentry.io/issues/`)
  page.searchParams.set("query", query)
  return { data: issues, link: page.href }
}

export function sentryIssues(desk: SourceDesk): Promise<AdminSource<SentryIssue[]>> {
  return kept(desk, "sentry", desk.settings.sentry ? undefined : sentryNames, () => readSentry(desk, "is:unresolved"))
}

export async function sentryOverview(desk: SourceDesk): Promise<AdminSource<AdminSentryIssues>> {
  const answer = await sentryIssues(desk)
  if (answer.state !== "live") return answer
  const now = desk.now()
  const issues = answer.data
    .slice(0, shown)
    .map(({ first, ...issue }) => ({ ...issue, fresh: now - Date.parse(first) <= fresh }))
  return { ...answer, data: { unresolved: answer.data.length, issues } }
}

export function sentryPerson(desk: SourceDesk, email: string, since: Date): Promise<AdminSource<AdminTimelineEntry[]>> {
  const sentry = desk.settings.sentry
  return kept(desk, `sentry:${email}`, sentry ? undefined : sentryNames, async () => {
    if (sentry === undefined) throw new Error("off")
    const query = `user.email:"${email.replaceAll(/["\\*]/g, "")}"`
    const headers = { authorization: `Bearer ${sentry.token}` }
    const api = `https://sentry.io/api/0`
    const org = encodeURIComponent(sentry.org)
    const found = await Promise.all(
      sentry.projects.map(async (project) => {
        const url = new URL(`${api}/projects/${org}/${encodeURIComponent(project)}/issues/`)
        url.searchParams.set("query", query)
        url.searchParams.set("limit", "100")
        const { json } = await asked(desk, url.href, { headers })
        return rows(json).map((raw) => ({ issue: record(raw), project }))
      }),
    )
    const newest = found
      .flat()
      .sort((a, b) => iso(b.issue.lastSeen).localeCompare(iso(a.issue.lastSeen)))
      .slice(0, personIssues)
    const errors = await Promise.all(
      newest.map(async ({ issue, project }) => {
        const url = new URL(`${api}/organizations/${org}/issues/${encodeURIComponent(text(issue.id))}/events/`)
        url.searchParams.set("query", query)
        url.searchParams.set("start", since.toISOString().slice(0, 19))
        url.searchParams.set("end", new Date(desk.now() + 60_000).toISOString().slice(0, 19))
        const { json } = await asked(desk, url.href, { headers })
        const shared = {
          kind: "error" as const,
          title: shownWords(issue.title, "Untitled issue"),
          project: text(record(issue.project).slug, project).slice(0, 120),
          link: link(issue.permalink),
        }
        return gathered(
          rows(json).map((raw) => iso(record(raw).dateCreated)),
          (at) => ({ at, until: at }),
        ).map(({ at, until, rows }) => ({ ...shared, at, until, count: rows.length }))
      }),
    )
    return { data: errors.flat() }
  })
}

export async function hogql(desk: SourceDesk, query: string, values: Json): Promise<readonly (readonly unknown[])[]> {
  const posthog = desk.settings.posthog
  if (posthog === undefined) throw new Error("off")
  const { json } = await asked(desk, `${posthog.host}/api/projects/${posthog.project}/query/`, {
    method: "POST",
    headers: { authorization: `Bearer ${posthog.key}`, "content-type": "application/json" },
    body: JSON.stringify({ query: { kind: "HogQLQuery", query, values } }),
  })
  return rows(record(json).results).map((row) => rows(row))
}

const firstFormat: ExportFormat = "pdf"
export const teamOut = "and toString(properties.internal) != 'true'"

export function posthogOverview(
  desk: SourceDesk,
  hideTeam: boolean,
  days: AdminPeriod,
): Promise<AdminSource<AdminProduct>> {
  const posthog = desk.settings.posthog
  return kept(desk, `posthog:${String(hideTeam)}:${String(days)}`, posthog ? undefined : posthogNames, async () => {
    const values = { from: new Date(periodOf(desk.now(), days).from).toISOString() }
    const team = hideTeam ? teamOut : ""
    const rows = await hogql(
      desk,
      `select event, if(event = 'deck_exported', toString(properties.format), toString(properties.tool)), count()
       from events where event in ('deck_exported', 'mcp_tool_called') and timestamp >= toDateTime({from}) ${team}
       group by 1, 2 order by 3 desc limit 1000`,
      values,
    )
    const named = (event: string) => rows.filter((row) => row[0] === event)
    const sum = (found: typeof rows) => found.reduce((total, row) => total + whole(row[2]), 0)
    const exported = named("deck_exported")
    const called = named("mcp_tool_called")
    const formats = exportFormats
      .map((format) => ({ format, count: sum(exported.filter((row) => text(row[1], firstFormat) === format)) }))
      .filter((each) => each.count > 0)
    const toolCalls = sum(called)
    const top = called[0]
    const topTool =
      top === undefined ? null : { name: text(top[1], "unknown").slice(0, 120), share: whole(top[2]) / toolCalls }
    return {
      data: { exports: sum(exported), formats, toolCalls, topTool },
      link: `${posthog?.host ?? ""}/project/${posthog?.project ?? ""}`,
    }
  })
}

const eventDays = 30
const freeEvents = 2_000_000
const shownEvents = 12

export function posthogStorage(desk: SourceDesk): Promise<AdminSource<AdminStorageData>> {
  const posthog = desk.settings.posthog
  return kept(desk, "posthog:storage", posthog ? undefined : posthogNames, async () => {
    const now = desk.now()
    const values = { since: new Date(now - eventDays * 86_400_000).toISOString() }
    const [readings, names] = await Promise.all([
      hogql(
        desk,
        `select max(timestamp), argMax(toFloat(properties.database), timestamp), argMax(toFloat(properties.edits), timestamp),
           argMax(toFloat(properties.layers), timestamp), argMax(toFloat(properties.originals), timestamp)
         from events where event = 'space_used' and timestamp >= toDateTime({since})
         group by toDate(toTimeZone(timestamp, 'UTC')) order by 1 limit 40`,
        values,
      ),
      hogql(
        desk,
        `select event, count() from events
         where timestamp >= toDateTime({since}) and event not in ('$exception', '$feature_flag_called')
         group by event order by 2 desc limit 1000`,
        values,
      ),
    ])
    return {
      data: {
        at: new Date(now).toISOString(),
        readings: readings.map(([at, database, edits, layers, originals]) => ({
          at: iso(at),
          database: whole(database),
          edits: whole(edits),
          layers: whole(layers),
          originals: whole(originals),
        })),
        events: {
          days: eventDays,
          total: names.reduce((sum, [, sent]) => sum + whole(sent), 0),
          free: freeEvents,
          names: names.slice(0, shownEvents).map(([name, sent]) => ({
            name: text(name, "unknown").slice(0, 200),
            count: whole(sent),
          })),
        },
      },
      link: `${posthog?.host ?? ""}/project/${posthog?.project ?? ""}`,
    }
  })
}
const didNames = { deck_exported: "exported", aira_limit_reached: "reached the Aira limit" } as const

const visitsQuery = `
  select part.1 as kind, part.2 as name, count() as visits from (
    select arrayJoin([('all', ''), ('site', if(site = '$direct', '', site)), ('page', page)]) as part from (
      select replaceRegexpOne(lower(ifNull(toString(properties.$referring_domain), '$direct')), '^www[.]', '') as site,
        ifNull(toString(properties.$pathname), '/') as page
      from events
      where event = '$pageview' and timestamp >= toDateTime({from})
        and ifNull(toString(properties.$virt_is_bot), '') != 'true'
    )
    where not arrayExists(own -> site = own or endsWith(site, concat('.', own)), splitByChar(' ', {own}))
  )
  group by kind, name order by visits desc, name limit ${String(shown)} by kind`

export function siteVisits(desk: SourceDesk, days: AdminPeriod): Promise<AdminSource<AdminVisits>> {
  const posthog = desk.settings.posthog
  return kept(desk, `posthog:visits:${String(days)}`, posthog ? undefined : posthogNames, async () => {
    const found = await hogql(desk, visitsQuery, {
      from: new Date(periodOf(desk.now(), days).from).toISOString(),
      own: desk.origins.map((origin) => new URL(origin).host.replace(/^www\./, "")).join(" "),
    })
    const named = (kind: string) =>
      found
        .filter((row) => row[0] === kind)
        .slice(0, shown)
        .map((row) => ({ name: text(row[1]), visits: whole(row[2]) }))
    return {
      data: {
        total: named("all")[0]?.visits ?? 0,
        sites: named("site").map(({ name, visits }) => ({ site: name === "" ? null : name.slice(0, 120), visits })),
        pages: named("page").map(({ name, visits }) => ({ page: name.slice(0, 200), visits })),
      },
      link: `${posthog?.host ?? ""}/project/${posthog?.project ?? ""}/web`,
    }
  })
}

export function posthogPerson(
  desk: SourceDesk,
  distinctId: string | undefined,
  since: Date,
): Promise<AdminSource<AdminTimelineEntry[]>> {
  const posthog = desk.settings.posthog
  const missing = posthog === undefined ? posthogNames : distinctId === undefined ? ["AIRA_USER_SECRET"] : undefined
  return kept(desk, `posthog:${distinctId ?? ""}`, missing, async () => {
    const values = { id: distinctId ?? "", since: since.toISOString() }
    const project = `${posthog?.host ?? ""}/project/${posthog?.project ?? ""}`
    const [recordings, events] = await Promise.all([
      hogql(
        desk,
        `select session_id, min(min_first_timestamp) as began,
           dateDiff('second', min(min_first_timestamp), max(max_last_timestamp))
         from raw_session_replay_events where distinct_id = {id} and min_first_timestamp >= toDateTime({since})
         group by session_id order by began desc limit 200`,
        values,
      ),
      hogql(
        desk,
        `select timestamp, event from events
         where distinct_id = {id} and timestamp >= toDateTime({since})
           and event in ('${Object.keys(didNames).join("', '")}')
         order by timestamp desc limit 200`,
        values,
      ),
    ])
    return {
      data: [
        ...recordings.map((row) => ({
          kind: "replay" as const,
          at: iso(row[1]),
          seconds: whole(row[2]),
          link: link(`${project}/replay/${encodeURIComponent(text(row[0]))}`),
        })),
        ...events.flatMap((row) => {
          const what = Object.entries(didNames).find(([name]) => name === row[1])?.[1]
          return what === undefined ? [] : [{ kind: "did" as const, at: iso(row[0]), what }]
        }),
      ],
    }
  })
}

export async function askGithub(desk: SourceDesk, route: string): Promise<unknown> {
  const github = desk.settings.github
  if (github === undefined) throw new Error("off")
  const { json } = await asked(desk, `https://api.github.com/repos/${github.repo}/${route}`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "airdesign-admin",
      ...(github.token === undefined ? {} : { authorization: `Bearer ${github.token}` }),
    },
  })
  return json
}

export function githubOverview(desk: SourceDesk): Promise<AdminSource<AdminShipping>> {
  const github = desk.settings.github
  return kept(desk, "github", github ? undefined : githubNames, async () => {
    const repo = github?.repo ?? ""
    const [deployments, runs] = await Promise.all([
      askGithub(desk, "deployments?per_page=1"),
      askGithub(desk, "actions/workflows/ci.yml/runs?branch=main&status=completed&per_page=10"),
    ])
    const last = record(rows(deployments)[0])
    const statuses =
      last.id === undefined ? [] : rows(await askGithub(desk, `deployments/${String(last.id)}/statuses?per_page=1`))
    const state = record(statuses[0]).state
    const finished = rows(record(runs).workflow_runs).map(record)
    return {
      data: {
        deploy:
          last.id === undefined
            ? null
            : {
                at: iso(last.created_at),
                title: `${text(last.environment, "deploy")} at ${text(last.sha).slice(0, 7)}`,
                ok: state === "success",
                link: link(`https://github.com/${repo}/deployments`),
              },
        checks:
          finished.length === 0
            ? null
            : {
                passed: finished.filter((run) => run.conclusion === "success").length,
                total: finished.length,
                link: link(`https://github.com/${repo}/actions/workflows/ci.yml?query=branch%3Amain`),
              },
      },
      link: `https://github.com/${repo}`,
    }
  })
}

const intercomApi = "https://api.intercom.io"

function intercomHeaders(desk: SourceDesk): Record<string, string> {
  return {
    authorization: `Bearer ${desk.settings.intercom?.token ?? ""}`,
    accept: "application/json",
    "content-type": "application/json",
    "intercom-version": "2.11",
  }
}

async function intercomInbox(desk: SourceDesk): Promise<string> {
  const { json } = await asked(desk, `${intercomApi}/me`, { headers: intercomHeaders(desk) })
  const app = text(record(record(json).app).id_code)
  return app.length === 0
    ? "https://app.intercom.com/"
    : `https://app.intercom.com/a/inbox/${encodeURIComponent(app)}/inbox`
}

async function conversations(desk: SourceDesk, query: Json): Promise<{ data: AdminConversations; link: string }> {
  const [inbox, found] = await Promise.all([
    intercomInbox(desk),
    asked(desk, `${intercomApi}/conversations/search`, {
      method: "POST",
      headers: intercomHeaders(desk),
      body: JSON.stringify({ query, pagination: { per_page: shown } }),
    }),
  ])
  const body = record(found.json)
  const opened = inbox.endsWith("/inbox")
  return {
    data: {
      open: whole(body.total_count),
      conversations: rows(body.conversations)
        .map(record)
        .map((row) => ({
          at: iso(row.updated_at),
          title: text(row.title) || text(record(row.source).subject) || "Conversation",
          link: link(opened ? `${inbox}/conversation/${encodeURIComponent(text(row.id))}` : inbox),
        })),
    },
    link: inbox,
  }
}

export function intercomOverview(desk: SourceDesk): Promise<AdminSource<AdminConversations>> {
  return kept(desk, "intercom", desk.settings.intercom ? undefined : intercomNames, () =>
    conversations(desk, { field: "open", operator: "=", value: true }),
  )
}

export function intercomPerson(desk: SourceDesk, email: string): Promise<AdminSource<AdminTimelineEntry[]>> {
  return kept(desk, `intercom:${email}`, desk.settings.intercom ? undefined : intercomNames, async () => {
    const contacts = await asked(desk, `${intercomApi}/contacts/search`, {
      method: "POST",
      headers: intercomHeaders(desk),
      body: JSON.stringify({ query: { field: "email", operator: "=", value: email } }),
    })
    const contact = text(record(rows(record(contacts.json).data)[0]).id)
    if (contact.length === 0) return { data: [] }
    const { data } = await conversations(desk, {
      operator: "AND",
      value: [
        { field: "contact_ids", operator: "=", value: contact },
        { field: "open", operator: "=", value: true },
      ],
    })
    return { data: data.conversations.map((each) => ({ kind: "support" as const, ...each })) }
  })
}

const linearIssues =
  "query FeedbackLinks($ids: [ID!]) { issues(filter: { id: { in: $ids } }, first: 50) { nodes { id url } } }"

async function askLinear(desk: SourceDesk, query: string, variables: Json = {}): Promise<Json> {
  const { json } = await asked(desk, "https://api.linear.app/graphql", {
    method: "POST",
    headers: { authorization: desk.settings.linear ?? "", "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
  })
  return record(record(json).data)
}

export function linearAnswers(desk: SourceDesk): Promise<AdminSource<object>> {
  return kept(desk, "linear", desk.settings.linear === undefined ? linearNames : undefined, async () => {
    const { viewer } = await askLinear(desk, "query Answers { viewer { id } }")
    if (typeof record(viewer).id !== "string") throw new Error("viewer")
    return { data: {} }
  })
}

export async function linearLinks(desk: SourceDesk, ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
  if (desk.settings.linear === undefined || ids.length === 0) return new Map()
  const sorted = [...new Set(ids)].sort()
  const answer = await kept(desk, `linear:${sorted.join(",")}`, undefined, async () => {
    const { issues } = await askLinear(desk, linearIssues, { ids: sorted })
    const nodes = rows(record(issues).nodes)
    return {
      data: nodes.flatMap((node): [string, string][] => {
        const issue = record(node)
        if (typeof issue.id !== "string") return []
        try {
          return [[issue.id, link(issue.url)]]
        } catch {
          return []
        }
      }),
    }
  })
  return new Map(answer.state === "live" ? answer.data : [])
}
