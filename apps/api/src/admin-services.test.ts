import {
  adminHealthServices,
  adminRoutes,
  adminServiceRoute,
  readAdminAgents,
  readAgentsService,
  readAdminOverview,
  readAdminHealth,
  readHealthService,
  readOverviewService,
  readPersonService,
} from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import { adminAgent } from "./admin/admin-credits.js"
import { openAdminDesk, type AdminOptions } from "./admin/admin-data.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const now = Date.UTC(2026, 10, 11, 12)
const issue = "8f1c2a8e-5b8c-4b51-a4e1-2f1d0e9b7c11"
const linearLink = "https://linear.app/team/issue/FB-12/chart"
const commit = "3e75676211e05486d6d4ff627b78749d2a2d0bdc"
const admin = "ana@example.com"
const person = "bo@example.com"

const options: AdminOptions = {
  settings: {
    emails: [admin],
    sentry: { token: "sentry-not-real", org: "org", projects: ["api"] },
    posthog: { key: "phx-not-real", project: "42", host: "https://us.posthog.com" },
    github: { repo: "owner/repo", token: undefined },
    intercom: undefined,
    linear: "linear-not-real",
  },
  team: ["team@example.com"],
  userSecret: "test-user-secret-not-real-0123456789abcdef",
  fetch: async (url) => {
    const { hostname, pathname } = new URL(url)
    asked.push(hostname)
    if (down.has(hostname)) return new Response(null, { status: 500 })
    if (hostname === "api.linear.app")
      return Response.json({ data: { viewer: { id: "ana" }, issues: { nodes: [{ id: issue, url: linearLink }] } } })
    if (hostname === "us.posthog.com") return Response.json({ results: [[0, 0, 0, 0, 0, 0]] })
    return Response.json(pathname.endsWith("/runs") ? { workflow_runs: [] } : [])
  },
}

const asked: string[] = []
const down = new Set<string>()
const cookies: Record<string, string> = {}
let base = ""
let close = async () => undefined as void
let pools: { session: ReturnType<typeof openPool>; deck: ReturnType<typeof openPool> }

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "admin-services-session")
  const deck = openPool(info.deck, "admin-services-deck")
  pools = { session, deck }
  const listen = new DeckListen(info.listen)
  const mails: Mail[] = []
  const served = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    now: () => now,
    send: async (mail) => {
      mails.push(mail)
    },
    admin: options,
    commit,
  })
  base = served.base
  close = async () => {
    await served.close()
    await listen.close()
    await session.end()
    await deck.end()
  }
  for (const email of [admin, person]) cookies[email] = await signInByCode(base, mails, email)
  const db = new Client({ connectionString: info.admin })
  await db.connect()
  await db.query(
    `insert into session.feedback (email, text, sender, app_commit, at, linear_issue)
     values ($1, 'The chart is wrong', 'person', 'test', $2, $3)`,
    [person, new Date(now), issue],
  )
  await db.query("insert into session.oauth_client (id, name, redirect_uris) values ('claude-1', 'Claude', '{}')")
  await db.query(
    `insert into session.oauth_grant
       (id, principal, code, generation, revoked, client_id, redirect_uri, challenge, code_hash, code_expires, connected)
     values (gen_random_uuid(), $1, 'used', 1, false, 'claude-1', 'https://agent.example/back', 'c', 'h', 0, $2)`,
    [person, new Date(now)],
  )
  await db.end()
}, 120_000)

beforeEach(() => {
  asked.length = 0
  down.clear()
})

afterAll(() => close())

const post = (route: string, body: object, who = admin) => ask(base, "POST", route, body, cookies[who])
const service = (body: object, who?: string) => post(adminServiceRoute.path, { hideTeam: true, ...body }, who)

it("answers the overview, the people and a person without asking any service", async () => {
  const overview = await post(adminRoutes.overview.path, { hideTeam: true })
  expect(readAdminOverview(overview.json)?.feedback).toMatchObject([{ email: person, issue }])
  expect((await post(adminRoutes.people.path, { hideTeam: true })).status).toBe(200)
  expect((await post(adminRoutes.agents.path, { hideTeam: true })).status).toBe(200)
  expect((await post(adminRoutes.person.path, { hideTeam: true, email: person })).status).toBe(200)
  expect(asked).toEqual([])
})

it("asks only the service it was asked for, and says when that one cannot be reached", async () => {
  down.add("api.github.com")
  const github = await service({ service: "github" })
  expect(readOverviewService("github", github.json)).toEqual({
    state: "unreachable",
    reason: "down",
    worked: null,
  })
  expect(new Set(asked)).toEqual(new Set(["api.github.com"]))
  down.clear()
  expect(readOverviewService("github", (await service({ service: "github" })).json)).toMatchObject({ state: "live" })
  asked.length = 0
  expect(readOverviewService("intercom", (await service({ service: "intercom" })).json)).toMatchObject({ state: "off" })
  expect(asked).toEqual([])
})

it("answers one person's services and the Linear links of their feedback", async () => {
  const sentry = await service({ service: "sentry", email: person })
  expect(readPersonService("sentry", sentry.json)).toMatchObject({ state: "live", data: [] })
  const linear = await service({ service: "linear", email: person })
  expect(readPersonService("linear", linear.json)).toEqual({ links: [{ issue, link: linearLink }] })
  expect(readOverviewService("linear", (await service({ service: "linear" })).json)).toEqual({
    links: [{ issue, link: linearLink }],
  })
})

it("answers the running version at once and each service's health on its own", async () => {
  const health = await post(adminRoutes.health.path, {})
  expect(readAdminHealth(health.json)).toMatchObject({ commit, started: new Date(now).toISOString() })
  expect(asked).toEqual([])
  const linear = await post(adminServiceRoute.path, { service: "linear", view: "health" })
  expect(readHealthService("linear", linear.json)).toMatchObject({ state: "live" })
  expect(asked).toEqual(["api.linear.app"])
})

it("gives an admin's agent the page's version and every service's health", async () => {
  const desk = openAdminDesk(options, () => now, [], commit)
  const answer = await adminAgent(pools, desk)(admin)?.admin({ view: "health", hideTeam: true })
  const page = readAdminHealth((await post(adminRoutes.health.path, {})).json)
  const services: Record<string, unknown> = {}
  for (const name of adminHealthServices)
    services[name] = (await post(adminServiceRoute.path, { service: name, view: "health" })).json
  expect(answer).toEqual({ ...page, ...services })
})

it("answers everyone who is not an admin, and an unknown person, what an unknown address answers", async () => {
  const shape = ({ status, text }: { status: number; text: string }) => ({ status, text })
  const missing = shape(await post("/admin/data/nothing-here", { hideTeam: true }))
  expect(missing.status).toBe(404)
  for (const name of ["sentry", "posthog", "visits", "github", "intercom", "linear", "agents"])
    expect(shape(await service({ service: name }, person))).toEqual(missing)
  for (const name of adminHealthServices)
    expect(shape(await post(adminServiceRoute.path, { service: name, view: "health" }, person))).toEqual(missing)
  expect(shape(await post(adminRoutes.health.path, {}, person))).toEqual(missing)
  expect(shape(await service({ service: "sentry", email: "nobody@example.com" }))).toEqual(missing)
  expect(asked).toEqual([])
})

it("answers what agents use as its own service, and the same to an admin's agent", async () => {
  const ask = { hideTeam: true, days: 30 } as const
  const page = readAdminAgents((await post(adminRoutes.agents.path, ask)).json)
  const use = readAgentsService((await service({ service: "agents", days: 30 })).json)
  expect(page).toMatchObject({
    period: { days: 30 },
    connected: { total: 1, agents: [{ agent: "Claude", people: 1 }] },
  })
  expect(use).toMatchObject({
    state: "live",
    data: { calls: 0, share: null, used: { total: 0, agents: [{ agent: "Claude", used: 0 }] } },
  })
  const agent = adminAgent(
    pools,
    openAdminDesk(options, () => now, []),
  )(admin)?.admin
  expect(await agent?.({ view: "agents", ...ask })).toEqual({ ...page, posthog: use })
  down.add("us.posthog.com")
  expect((await service({ service: "agents", days: 90 })).json).toMatchObject({ state: "unreachable", reason: "down" })
  expect((await service({ service: "agents", days: 14 })).status).toBe(400)
})

it("refuses a service it does not have", async () => {
  expect((await service({ service: "stripe" })).status).toBe(400)
  expect((await service({ service: "github", email: person })).status).toBe(400)
})

it("gives an admin's agent every service in the one overview call", async () => {
  const agent = adminAgent(
    pools,
    openAdminDesk(options, () => now, ["https://site.example", "https://app.example"]),
  )(admin)?.admin
  const overview = await agent?.({ view: "overview", days: 7, hideTeam: true })
  expect(Object.keys(overview ?? {}).slice(-2)).toEqual(["returning", "bars"])
  expect(overview).toMatchObject({
    people: 2,
    feedback: [{ email: person, link: linearLink }],
    sentry: { state: "live" },
    posthog: { state: "live" },
    visits: { state: "live", data: { total: 0, sites: [], pages: [] } },
    github: { state: "live" },
    intercom: { state: "off" },
  })
  expect(await agent?.({ view: "person", email: person, hideTeam: true })).toMatchObject({
    timeline: { entries: expect.arrayContaining([expect.objectContaining({ kind: "feedback", link: linearLink })]) },
    services: { sentry: { state: "live" }, posthog: { state: "live" }, intercom: { state: "off" } },
  })
})
