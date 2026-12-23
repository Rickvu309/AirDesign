import type {
  AdminConversations,
  AdminPersonProduct,
  AdminProduct,
  AdminSentryIssues,
  AdminShipping,
} from "@airdesign/catalog"

import type { AdminSettings } from "../platform/start-settings.js"

type AdminSource<Data> =
  | { state: "off"; settings: string[] }
  | { state: "unreachable" }
  | { state: "live"; data: Data; link?: string }

export type AdminFetch = (url: string, init: RequestInit) => Promise<Response>

export type SourceDesk = {
  readonly settings: AdminSettings
  readonly fetch: AdminFetch
  readonly now: () => number
  readonly wait: number
  readonly kept: Map<string, { readonly at: number; readonly answer: Promise<AdminSource<unknown>> }>
}

const keptFor = 60_000
const fresh = 7 * 86_400_000
const shown = 5

type Json = Record<string, unknown>

function record(value: unknown): Json {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : {}
}

function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : []
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.replace(/<[^<>]*>/g, "").slice(0, 500) : fallback
}

function whole(value: unknown): number {
  const number = typeof value === "string" ? Number(value) : value
  return typeof number === "number" && Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0
}

function iso(value: unknown): string {
  const at = typeof value === "number" ? new Date(value * 1000) : new Date(String(value))
  if (Number.isNaN(at.getTime())) throw new Error("time")
  return at.toISOString()
}

function link(value: unknown): string {
  const url = new URL(String(value))
  if (url.protocol !== "https:") throw new Error("link")
  return url.href
}

function weekStart(now: number): number {
  const day = new Date(now)
  return Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
}

async function asked(
  desk: SourceDesk,
  url: string,
  init: RequestInit = {},
): Promise<{ json: unknown; headers: Headers }> {
  const response = await desk.fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(desk.wait) })
  if (!response.ok) {
    await response.body?.cancel()
    throw new Error(String(response.status))
  }
  return { json: await response.json(), headers: response.headers }
}

function kept<Data>(
  desk: SourceDesk,
  key: string,
  settings: readonly string[] | undefined,
  read: () => Promise<{ readonly data: Data; readonly link?: string }>,
): Promise<AdminSource<Data>> {
  if (settings !== undefined) return Promise.resolve({ state: "off", settings: [...settings] })
  const now = desk.now()
  const found = desk.kept.get(key)
  if (found !== undefined && now - found.at < keptFor) return found.answer as Promise<AdminSource<Data>>
  const answer: Promise<AdminSource<Data>> = read().then(
    (live) => ({ state: "live", ...live }),
    () => {
      if (desk.kept.get(key)?.answer === answer) desk.kept.delete(key)
      return { state: "unreachable" }
    },
  )
  desk.kept.set(key, { at: now, answer })
  return answer
}

const sentryNames = ["SENTRY_READ_TOKEN", "SENTRY_ORG", "SENTRY_PROJECTS"]
const posthogNames = ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"]
const githubNames = ["GITHUB_REPO"]
const intercomNames = ["INTERCOM_ACCESS_TOKEN"]

async function sentryIssues(desk: SourceDesk, query: string): Promise<{ data: AdminSentryIssues; link: string }> {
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
      return list(json).map((raw) => ({ raw: record(raw), project }))
    }),
  )
  const now = desk.now()
  const issues = found
    .flat()
    .map(({ raw, project }) => ({
      title: text(raw.title, "Untitled issue"),
      where: text(raw.culprit),
      project: text(record(raw.project).slug, project).slice(0, 120),
      events: whole(raw.count),
      people: whole(raw.userCount),
      seen: iso(raw.lastSeen),
      fresh: now - new Date(iso(raw.firstSeen)).getTime() <= fresh,
      link: link(raw.permalink),
    }))
    .sort((a, b) => b.events - a.events)
  const page = new URL(`https://${encodeURIComponent(sentry.org)}.sentry.io/issues/`)
  page.searchParams.set("query", query)
  return { data: { unresolved: issues.length, issues: issues.slice(0, shown) }, link: page.href }
}

export function sentryOverview(desk: SourceDesk): Promise<AdminSource<AdminSentryIssues>> {
  return kept(desk, "sentry", desk.settings.sentry ? undefined : sentryNames, () => sentryIssues(desk, "is:unresolved"))
}

export function sentryPerson(desk: SourceDesk, email: string): Promise<AdminSource<AdminSentryIssues>> {
  return kept(desk, `sentry:${email}`, desk.settings.sentry ? undefined : sentryNames, () =>
    sentryIssues(desk, `is:unresolved user.email:${email}`),
  )
}

async function hogql(desk: SourceDesk, query: string, values: Json): Promise<readonly (readonly unknown[])[]> {
  const posthog = desk.settings.posthog
  if (posthog === undefined) throw new Error("off")
  const { json } = await asked(desk, `${posthog.host}/api/projects/${posthog.project}/query/`, {
    method: "POST",
    headers: { authorization: `Bearer ${posthog.key}`, "content-type": "application/json" },
    body: JSON.stringify({ query: { kind: "HogQLQuery", query, values } }),
  })
  return list(record(json).results).map((row) => list(row))
}

const teamOut = "and toString(properties.internal) != 'true'"

export function posthogOverview(desk: SourceDesk, hideTeam: boolean): Promise<AdminSource<AdminProduct>> {
  const posthog = desk.settings.posthog
  return kept(desk, `posthog:${String(hideTeam)}`, posthog ? undefined : posthogNames, async () => {
    const values = { monday: new Date(weekStart(desk.now())).toISOString() }
    const team = hideTeam ? teamOut : ""
    const [counts, tools] = await Promise.all([
      hogql(
        desk,
        `select countIf(event = 'deck_exported'), countIf(event = 'mcp_tool_called') from events
         where event in ('deck_exported', 'mcp_tool_called') and timestamp >= toDateTime({monday}) ${team}`,
        values,
      ),
      hogql(
        desk,
        `select toString(properties.tool), count() from events
         where event = 'mcp_tool_called' and timestamp >= toDateTime({monday}) ${team}
         group by 1 order by 2 desc limit 1`,
        values,
      ),
    ])
    const exports = whole(counts[0]?.[0])
    const toolCalls = whole(counts[0]?.[1])
    const top = tools[0]
    const topTool =
      top === undefined || toolCalls === 0
        ? null
        : { name: text(top[0], "unknown").slice(0, 120), share: Math.min(1, whole(top[1]) / toolCalls) }
    return { data: { exports, toolCalls, topTool }, link: `${posthog?.host ?? ""}/project/${posthog?.project ?? ""}` }
  })
}

export function posthogPerson(
  desk: SourceDesk,
  distinctId: string | undefined,
): Promise<AdminSource<AdminPersonProduct>> {
  const posthog = desk.settings.posthog
  const missing = posthog === undefined ? posthogNames : distinctId === undefined ? ["AIRA_USER_SECRET"] : undefined
  return kept(desk, `posthog:${distinctId ?? ""}`, missing, async () => {
    const values = { id: distinctId ?? "" }
    const project = `${posthog?.host ?? ""}/project/${posthog?.project ?? ""}`
    const [recordings, events] = await Promise.all([
      hogql(
        desk,
        `select session_id, min(min_first_timestamp) as began,
           dateDiff('second', min(min_first_timestamp), max(max_last_timestamp))
         from raw_session_replay_events where distinct_id = {id}
         group by session_id order by began desc limit ${String(shown)}`,
        values,
      ),
      hogql(
        desk,
        "select timestamp, event from events where distinct_id = {id} order by timestamp desc limit 20",
        values,
      ),
    ])
    return {
      data: {
        replays: recordings.map((row) => ({
          at: iso(row[1]),
          seconds: whole(row[2]),
          link: link(`${project}/replay/${encodeURIComponent(text(row[0]))}`),
        })),
        events: events.map((row) => ({ at: iso(row[0]), event: text(row[1]).slice(0, 120) })),
      },
      link: project,
    }
  })
}

export function githubOverview(desk: SourceDesk): Promise<AdminSource<AdminShipping>> {
  const github = desk.settings.github
  return kept(desk, "github", github ? undefined : githubNames, async () => {
    const repo = github?.repo ?? ""
    const headers = {
      accept: "application/vnd.github+json",
      "user-agent": "airdesign-admin",
      ...(github?.token === undefined ? {} : { authorization: `Bearer ${github.token}` }),
    }
    const api = `https://api.github.com/repos/${repo}`
    const [deployments, runs] = await Promise.all([
      asked(desk, `${api}/deployments?per_page=1`, { headers }),
      asked(desk, `${api}/actions/workflows/ci.yml/runs?branch=main&status=completed&per_page=10`, { headers }),
    ])
    const last = record(list(deployments.json)[0])
    const statuses =
      last.id === undefined
        ? []
        : list((await asked(desk, `${api}/deployments/${String(last.id)}/statuses?per_page=1`, { headers })).json)
    const state = record(statuses[0]).state
    const finished = list(record(runs.json).workflow_runs).map(record)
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
  const rows = list(body.conversations).map(record)
  const opened = inbox.endsWith("/inbox")
  return {
    data: {
      open: whole(body.total_count),
      conversations: rows.map((row) => ({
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

export function intercomPerson(desk: SourceDesk, email: string): Promise<AdminSource<AdminConversations>> {
  return kept(desk, `intercom:${email}`, desk.settings.intercom ? undefined : intercomNames, async () => {
    const contacts = await asked(desk, `${intercomApi}/contacts/search`, {
      method: "POST",
      headers: intercomHeaders(desk),
      body: JSON.stringify({ query: { field: "email", operator: "=", value: email } }),
    })
    const contact = text(record(list(record(contacts.json).data)[0]).id)
    if (contact.length === 0) return { data: { open: 0, conversations: [] }, link: await intercomInbox(desk) }
    return conversations(desk, {
      operator: "AND",
      value: [
        { field: "contact_ids", operator: "=", value: contact },
        { field: "open", operator: "=", value: true },
      ],
    })
  })
}

const linearIssues =
  "query FeedbackLinks($ids: [ID!]) { issues(filter: { id: { in: $ids } }, first: 50) { nodes { id url } } }"

export async function linearLinks(desk: SourceDesk, ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
  const key = desk.settings.linear
  if (key === undefined || ids.length === 0) return new Map()
  const sorted = [...new Set(ids)].sort()
  const answer = await kept(desk, `linear:${sorted.join(",")}`, undefined, async () => {
    const { json } = await asked(desk, "https://api.linear.app/graphql", {
      method: "POST",
      headers: { authorization: key, "content-type": "application/json" },
      body: JSON.stringify({ query: linearIssues, variables: { ids: sorted } }),
    })
    const nodes = list(record(record(record(json).data).issues).nodes)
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
