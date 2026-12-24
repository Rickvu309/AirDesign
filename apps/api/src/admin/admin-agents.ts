import {
  viewTools,
  type AdminAgents,
  type AdminAgentsAnswer,
  type AdminAgentUse,
  type AdminPeriod,
  type AdminSource,
} from "@airdesign/catalog"

import { accountRows } from "../account/account-counts.js"
import { registeredClientName } from "../oauth/clients.js"
import { liveAgents, type AgentRow } from "../oauth/grant-counts.js"
import type { Sql } from "../platform/pool.js"
import { accountId } from "../signals/signals.js"
import { kept, text, whole, type SourceDesk } from "./admin-ask.js"
import { isAdmin, type AdminDeps, type AdminDesk } from "./admin-data.js"
import { periodOf } from "./admin-figures.js"
import { refusalWords } from "./admin-refusals.js"
import { hogql, posthogNames, teamOut } from "./admin-sources.js"

type Ask = { readonly hideTeam: boolean; readonly days: AdminPeriod }
type Row = {
  readonly agent: string
  readonly tool: string
  readonly refusal: string
  readonly now: number
  readonly before: number
}
type Calls = { readonly use: Omit<AdminAgentUse, "used">; readonly callers: ReadonlySet<string> }

const fewestForShare = 20
const mostRows = 5_000
const mostCallers = 50_000
const agentCalls = `event = 'mcp_tool_called' and toString(properties.tool) not in (${Object.values(viewTools)
  .map((name) => `'${name}'`)
  .join(", ")})`

function countedIn(rows: readonly Row[], period: "now" | "before") {
  const calls = rows.reduce((sum, row) => sum + row[period], 0)
  const refused = rows.reduce((sum, row) => sum + (row.refusal === "" ? 0 : row[period]), 0)
  return { calls, refused, share: calls < fewestForShare ? null : refused / calls }
}

function compared(rows: readonly Row[], recorded: boolean) {
  return { ...countedIn(rows, "now"), before: recorded ? countedIn(rows, "before") : null }
}

function groupsOf(rows: readonly Row[], key: "agent" | "tool" | "refusal"): [string, Row[]][] {
  const groups = new Map<string, Row[]>()
  for (const row of rows) {
    const group = groups.get(row[key])
    if (group === undefined) groups.set(row[key], [row])
    else group.push(row)
  }
  return [...groups]
}

const busiest = (a: ReturnType<typeof compared>, b: ReturnType<typeof compared>) =>
  b.calls - a.calls || (b.before?.calls ?? 0) - (a.before?.calls ?? 0)

function useOf(rows: readonly Row[], recorded: boolean): Calls["use"] {
  return {
    ...compared(rows, recorded),
    agents: groupsOf(rows, "agent")
      .map(([agent, own]) => ({ agent, ...compared(own, recorded) }))
      .sort((a, b) => busiest(a, b) || a.agent.localeCompare(b.agent))
      .slice(0, 50),
    tools: groupsOf(rows, "tool")
      .map(([tool, own]) => ({ tool, ...compared(own, recorded) }))
      .sort((a, b) => busiest(a, b) || a.tool.localeCompare(b.tool))
      .slice(0, 50),
    refusals: groupsOf(rows, "refusal")
      .filter(([code]) => code !== "")
      .map(([code, own]) => ({
        code,
        words: refusalWords(code),
        count: countedIn(own, "now").calls,
        before: recorded ? countedIn(own, "before").calls : null,
        agents: groupsOf(own, "agent")
          .map(([agent, theirs]) => ({ agent, count: countedIn(theirs, "now").calls }))
          .filter((each) => each.count > 0)
          .sort((a, b) => b.count - a.count || a.agent.localeCompare(b.agent))
          .slice(0, 5)
          .map((each) => each.agent),
      }))
      .sort((a, b) => b.count - a.count || (b.before ?? 0) - (a.before ?? 0) || a.code.localeCompare(b.code))
      .slice(0, 60),
  }
}

const unnamedGrant = "Agent"

function clientsOf(grant: string): readonly [string, ...string[]] {
  const name = registeredClientName(grant)
  return name === unnamedGrant ? [registeredClientName(null), name] : [name]
}

const shownName = (client: string) => text(clientsOf(client)[0]).trim().slice(0, 120)

const callerKey = (id: string, client: string) => `${id} ${client}`

const iso = (at: number) => new Date(at).toISOString()

function posthogCalls(desk: SourceDesk, ask: Ask) {
  const posthog = desk.settings.posthog
  const key = `posthog:agents:${String(ask.hideTeam)}:${String(ask.days)}`
  return kept<Calls>(desk, key, posthog ? undefined : posthogNames, async () => {
    const now = desk.now()
    const period = periodOf(now, ask.days)
    const [from, to] = [iso(period.from), iso(now)]
    const [before, until] = [iso(period.before.from), iso(period.before.to)]
    const [calls, callers] = await Promise.all([
      hogql(
        desk,
        `select toString(properties.client), toString(properties.tool),
           if(toString(properties.ok) = 'true', '', coalesce(toString(properties.refusal), 'unknown')),
           countIf(timestamp >= toDateTime({from})), countIf(timestamp <= toDateTime({until})),
           (select min(timestamp) from events where event = 'mcp_tool_called') <= toDateTime({before})
         from events where ${agentCalls} and timestamp >= toDateTime({before})
           and timestamp <= toDateTime({to})
           and (timestamp >= toDateTime({from}) or timestamp <= toDateTime({until})) ${ask.hideTeam ? teamOut : ""}
         group by 1, 2, 3 limit ${String(mostRows)}`,
        { from, to, before, until },
      ),
      hogql(
        desk,
        `select distinct distinct_id, toString(properties.client) from events
         where ${agentCalls} and timestamp >= toDateTime({from}) and timestamp <= toDateTime({to})
         limit ${String(mostCallers)}`,
        { from, to },
      ),
    ])
    if (calls.length >= mostRows || callers.length >= mostCallers) throw new Error("more rows than one answer holds")
    const recorded = Number(calls[0]?.[5]) === 1
    const rows = calls.map((row) => ({
      agent: shownName(text(row[0])),
      tool: text(row[1], "unknown").slice(0, 120),
      refusal: text(row[2]).slice(0, 40),
      now: whole(row[3]),
      before: whole(row[4]),
    }))
    return {
      data: {
        use: useOf(recorded ? rows : rows.filter((row) => row.now > 0), recorded),
        callers: new Set(callers.map((row) => callerKey(text(row[0]), text(row[1])))),
      },
      link: `${posthog?.host ?? ""}/project/${posthog?.project ?? ""}`,
    }
  })
}

async function shownAgents(session: Sql, desk: AdminDesk, hideTeam: boolean) {
  const grants = await liveAgents(session)
  const shown = hideTeam ? grants.filter((grant) => !desk.team.has(grant.principal.toLowerCase())) : grants
  const agents = new Map<string, AgentRow[]>()
  for (const grant of shown) {
    const agent = shownName(grant.name)
    const found = agents.get(agent)
    if (found === undefined) agents.set(agent, [grant])
    else found.push(grant)
  }
  return [...agents]
    .map(([agent, own]) => ({ agent, grants: own, people: peopleIn(own) }))
    .sort((a, b) => b.people - a.people || a.agent.localeCompare(b.agent))
}

const peopleIn = (grants: readonly AgentRow[]) => new Set(grants.map((grant) => grant.principal)).size
const totalOf = (counts: readonly number[]) => counts.reduce((sum, count) => sum + count, 0)

export async function agentsUse(session: Sql, desk: AdminDesk, ask: Ask): Promise<AdminSource<AdminAgentUse>> {
  const [posthog, connected] = await Promise.all([posthogCalls(desk, ask), shownAgents(session, desk, ask.hideTeam)])
  if (posthog.state !== "live") return posthog
  const { use, callers } = posthog.data
  const secret = desk.userSecret
  if (secret === undefined) return { ...posthog, data: { ...use, used: null } }
  const called = ({ principal, name }: AgentRow) =>
    clientsOf(name).some((client) => callers.has(callerKey(accountId(secret, principal), text(client))))
  const agents = connected.map(({ agent, grants }) => ({ agent, used: peopleIn(grants.filter(called)) }))
  return {
    ...posthog,
    data: { ...use, used: { total: totalOf(agents.map((each) => each.used)), agents: agents.slice(0, 50) } },
  }
}

export async function adminAgents(
  { session, desk }: AdminDeps,
  viewer: string | undefined,
  ask: Ask,
): Promise<AdminAgents | "not-found"> {
  if (!isAdmin(desk, viewer)) return "not-found"
  const now = desk.now()
  const { days, from, before } = periodOf(now, ask.days)
  const [accounts, connected] = await Promise.all([accountRows(session), shownAgents(session, desk, ask.hideTeam)])
  return {
    at: iso(now),
    period: { days, from: iso(from), before: { from: iso(before.from), to: iso(before.to) } },
    hideTeam: ask.hideTeam,
    hidden: accounts.filter((account) => desk.team.has(account.email.toLowerCase())).length,
    connected: {
      total: totalOf(connected.map((each) => each.people)),
      agents: connected.slice(0, 50).map(({ agent, people }) => ({ agent, people })),
    },
  }
}

export async function wholeAgents(
  deps: AdminDeps,
  desk: AdminDesk,
  viewer: string | undefined,
  ask: Ask,
): Promise<AdminAgentsAnswer | "not-found"> {
  const [page, posthog] = await Promise.all([adminAgents(deps, viewer, ask), agentsUse(deps.session, desk, ask)])
  return page === "not-found" ? page : { ...page, posthog }
}
