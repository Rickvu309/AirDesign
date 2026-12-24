import { viewTools } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"

import type { Sql } from "../platform/pool.js"
import { accountId } from "../signals/signals.js"
import { adminAgents, agentsUse } from "./admin-agents.js"
import { openAdminDesk, type AdminDesk } from "./admin-data.js"

const secret = "test-user-secret-not-real-0123456789abcdef"
const wednesday = Date.UTC(2026, 10, 11, 12)

type Asked = { readonly query: string; readonly values: Record<string, string> }
type Results = { readonly calls: readonly unknown[][]; readonly callers?: readonly unknown[][] }

const grants = [
  { principal: "ana@example.com", name: "Claude", connected: null },
  { principal: "bo@example.com", name: "Claude", connected: null },
  { principal: "bo@example.com", name: "Codex", connected: null },
  { principal: "team@example.com", name: "Claude", connected: null },
]
const accounts = ["ana@example.com", "bo@example.com", "team@example.com"].map((email) => ({ email }))
const sessionOf = (rows: readonly object[]) =>
  ({ query: async (sql: string) => ({ rows: sql.includes("oauth_grant") ? rows : accounts }) }) as unknown as Sql
const session = sessionOf(grants)

async function liveUse(from: Sql, desk: AdminDesk, hideTeam = true) {
  const answer = await agentsUse(from, desk, { hideTeam, days: 7 })
  if (answer.state !== "live") throw new Error("PostHog is not live")
  return answer.data
}

function deskOf(answer: Results | "down", userSecret: string | undefined = secret) {
  const asked: Asked[] = []
  const desk = openAdminDesk(
    {
      settings: {
        emails: ["ana@example.com"],
        posthog: { key: "phx-not-real", project: "42", host: "https://us.posthog.com" },
        sentry: undefined,
        github: undefined,
        intercom: undefined,
        linear: undefined,
      },
      team: ["team@example.com"],
      ...(userSecret === "" ? {} : { userSecret }),
      fetch: async (_url, init) => {
        const { query } = JSON.parse(String(init.body)) as { query: Asked }
        asked.push(query)
        if (answer === "down") return new Response("no", { status: 500 })
        return Response.json({ results: query.query.includes("distinct_id") ? (answer.callers ?? []) : answer.calls })
      },
    },
    () => wednesday,
    [],
  )
  return { asked, desk: desk as AdminDesk }
}

const calls = [
  ["Claude", "airdesign_execute", "", 90, 40, true],
  ["Claude", "airdesign_execute", "field", 9, 2, true],
  ["Claude", "airdesign_read_skill", "", 1, 8, true],
  ["Aira", "airdesign_execute", "", 1, 0, true],
  ["Aira", "airdesign_execute", "field", 1, 0, true],
  ["Aira", "airdesign_execute", "brand-new-code", 0, 1, true],
]

describe("what agents use", () => {
  it("counts calls and refusals for each agent, tool and reason against the same stretch before", async () => {
    const { desk } = deskOf({ calls })
    const data = await liveUse(session, desk)
    expect(data).toMatchObject({ calls: 102, refused: 10, share: 10 / 102, before: { calls: 51, refused: 3 } })
    expect(data.agents).toEqual([
      { agent: "Claude", calls: 100, refused: 9, share: 0.09, before: { calls: 50, refused: 2, share: 0.04 } },
      { agent: "Aira", calls: 2, refused: 1, share: null, before: { calls: 1, refused: 1, share: null } },
    ])
    expect(data.tools.map((each) => [each.tool, each.calls, each.refused])).toEqual([
      ["airdesign_execute", 101, 10],
      ["airdesign_read_skill", 1, 0],
    ])
    expect(data.refusals).toEqual([
      {
        code: "field",
        words: "Sent a field that is missing, unknown or in the wrong form",
        count: 10,
        before: 2,
        agents: ["Claude", "Aira"],
      },
      { code: "brand-new-code", words: "No description for this reason yet", count: 0, before: 1, agents: [] },
    ])
  })

  it("says there is nothing to compare with when calls were not recorded that early", async () => {
    const early = calls.map((row) => [...row.slice(0, 5), false])
    const use = await liveUse(session, deskOf({ calls: early }).desk)
    expect(use).toMatchObject({ calls: 102, before: null })
    expect(use.agents.map((each) => each.before)).toEqual([null, null])
    expect(use.refusals.map(({ code, before }) => [code, before])).toEqual([["field", null]])
  })

  it("counts a call as refused unless it says it was fine, in each stretch and never between them", async () => {
    const { asked, desk } = deskOf({ calls })
    await liveUse(session, desk)
    const views = Object.values(viewTools)
      .map((name) => `'${name}'`)
      .join(", ")
    const agentCalls = `event = 'mcp_tool_called' and toString(properties.tool) not in (${views})`
    const queries = asked.map(({ query }) => query.replace(/\s+/g, " "))
    expect(queries).toEqual([
      [
        "select toString(properties.client), toString(properties.tool),",
        "if(toString(properties.ok) = 'true', '', coalesce(toString(properties.refusal), 'unknown')),",
        "countIf(timestamp >= toDateTime({from})), countIf(timestamp <= toDateTime({until})),",
        "(select min(timestamp) from events where event = 'mcp_tool_called') <= toDateTime({before})",
        `from events where ${agentCalls} and timestamp >= toDateTime({before}) and timestamp <= toDateTime({to})`,
        "and (timestamp >= toDateTime({from}) or timestamp <= toDateTime({until}))",
        "and toString(properties.internal) != 'true' group by 1, 2, 3 limit 5000",
      ].join(" "),
      [
        `select distinct distinct_id, toString(properties.client) from events where ${agentCalls}`,
        "and timestamp >= toDateTime({from}) and timestamp <= toDateTime({to}) limit 50000",
      ].join(" "),
    ])
  })

  it("asks for whole UTC days ending today, without the team or the chat view's own polling", async () => {
    const { asked, desk } = deskOf({ calls })
    await liveUse(session, desk)
    expect(asked[0]?.values).toEqual({
      before: "2026-10-29T00:00:00.000Z",
      from: "2026-11-05T00:00:00.000Z",
      to: "2026-11-11T12:00:00.000Z",
      until: "2026-11-04T12:00:00.000Z",
    })
    expect(asked[0]?.query).toContain("properties.internal")
    for (const { query } of asked) for (const tool of Object.values(viewTools)) expect(query).toContain(`'${tool}'`)
    const all = deskOf({ calls })
    await liveUse(session, all.desk, false)
    expect(all.asked[0]?.query).not.toContain("properties.internal")
  })

  it("counts a connected agent as used only when that person's agent called", async () => {
    const callers = [
      [accountId(secret, "bo@example.com"), "Claude"],
      [accountId(secret, "ana@example.com"), "Aira"],
      [accountId(secret, "team@example.com"), "Claude"],
    ]
    const { desk } = deskOf({ calls, callers })
    const { used } = await liveUse(session, desk)
    expect(used).toEqual({
      total: 1,
      agents: [
        { agent: "Claude", used: 1 },
        { agent: "Codex", used: 0 },
      ],
    })
    expect((await liveUse(session, desk, false)).used?.total).toBe(2)
  })

  it("lists connected agents and the period from the database alone, to admins only", async () => {
    const { asked, desk } = deskOf({ calls })
    const deps = { session, deck: session, desk }
    const page = await adminAgents(deps, "ana@example.com", { hideTeam: true, days: 7 })
    expect(page).toEqual({
      at: "2026-11-11T12:00:00.000Z",
      period: {
        days: 7,
        from: "2026-11-05T00:00:00.000Z",
        before: { from: "2026-10-29T00:00:00.000Z", to: "2026-11-04T12:00:00.000Z" },
      },
      hideTeam: true,
      hidden: 1,
      connected: {
        total: 3,
        agents: [
          { agent: "Claude", people: 2 },
          { agent: "Codex", people: 1 },
        ],
      },
    })
    expect(await adminAgents(deps, "ana@example.com", { hideTeam: false, days: 7 })).toMatchObject({
      hidden: 1,
      connected: { total: 4 },
    })
    expect(await adminAgents(deps, "bo@example.com", { hideTeam: true, days: 7 })).toBe("not-found")
    expect(asked).toEqual([])
  })

  it("names an agent the same way in its calls as among the connected ones", async () => {
    const odd = [
      ["Agent", "airdesign_execute", "", 2, 0, true],
      ["Unknown", "airdesign_execute", "", 1, 0, true],
      ["bo@example.com laptop", "airdesign_execute", "", 1, 0, true],
      ["Foo <beta>", "airdesign_execute", "", 1, 0, true],
    ]
    const own = sessionOf([{ principal: "bo@example.com", name: "Foo <beta>", connected: null }])
    const { desk } = deskOf({ calls: odd })
    const use = await liveUse(own, desk)
    expect(use.agents.map(({ agent, calls: made }) => [agent, made])).toEqual([
      ["Unknown", 4],
      ["Foo", 1],
    ])
    expect(use.used?.agents).toEqual([{ agent: "Foo", used: 0 }])
  })

  it("matches an agent that registered no usable name to its calls, and never shows an email in a name", async () => {
    const unnamed = [
      { principal: "ana@example.com", name: "Agent", connected: null },
      { principal: "bo@example.com", name: "bo@example.com laptop", connected: null },
      { principal: "bo@example.com", name: "Agent", connected: null },
    ]
    const own = sessionOf(unnamed)
    const callers = unnamed.map((grant) => [accountId(secret, grant.principal), "Unknown"])
    const { desk } = deskOf({ calls, callers })
    expect((await liveUse(own, desk)).used).toEqual({ total: 2, agents: [{ agent: "Unknown", used: 2 }] })
    expect(
      await adminAgents({ session: own, deck: own, desk }, "ana@example.com", { hideTeam: true, days: 7 }),
    ).toMatchObject({ connected: { total: 2, agents: [{ agent: "Unknown", people: 2 }] } })
  })

  it("says PostHog cannot be reached, and leaves use unknown when no secret is set", async () => {
    expect(await agentsUse(session, deskOf("down").desk, { hideTeam: true, days: 7 })).toEqual({
      state: "unreachable",
      reason: "down",
      worked: null,
    })
    expect((await liveUse(session, deskOf({ calls }, "").desk)).used).toBeNull()
  })

  it("answers unreachable instead of a short count when PostHog cuts the rows", async () => {
    const many = Array.from({ length: 5_000 }, (_, at) => [`Agent ${String(at)}`, "airdesign_execute", "", 1, 0])
    expect(await agentsUse(session, deskOf({ calls: many }).desk, { hideTeam: true, days: 7 })).toEqual({
      state: "unreachable",
      reason: "unexpected",
      worked: null,
    })
    const callers = Array.from({ length: 50_000 }, (_, at) => [String(at), "Claude"])
    expect(await agentsUse(session, deskOf({ calls, callers }).desk, { hideTeam: true, days: 7 })).toEqual({
      state: "unreachable",
      reason: "unexpected",
      worked: null,
    })
  })
})
