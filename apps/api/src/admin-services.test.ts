import {
  adminRoutes,
  adminServiceRoute,
  readAdminOverview,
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
      return Response.json({ data: { issues: { nodes: [{ id: issue, url: linearLink }] } } })
    if (hostname === "us.posthog.com") return Response.json({ results: [] })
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
  expect((await post(adminRoutes.person.path, { hideTeam: true, email: person })).status).toBe(200)
  expect(asked).toEqual([])
})

it("asks only the service it was asked for, and says when that one cannot be reached", async () => {
  down.add("api.github.com")
  const github = await service({ service: "github" })
  expect(readOverviewService("github", github.json)).toEqual({ state: "unreachable" })
  expect(new Set(asked)).toEqual(new Set(["api.github.com"]))
  down.clear()
  expect(readOverviewService("github", (await service({ service: "github" })).json)).toMatchObject({ state: "live" })
  asked.length = 0
  expect(readOverviewService("intercom", (await service({ service: "intercom" })).json)).toMatchObject({ state: "off" })
  expect(asked).toEqual([])
})

it("answers one person's services and the Linear links of their feedback", async () => {
  const sentry = await service({ service: "sentry", email: person })
  expect(readPersonService("sentry", sentry.json)).toMatchObject({ state: "live", data: { unresolved: 0 } })
  const linear = await service({ service: "linear", email: person })
  expect(readPersonService("linear", linear.json)).toEqual({ links: [{ issue, link: linearLink }] })
  expect(readOverviewService("linear", (await service({ service: "linear" })).json)).toEqual({
    links: [{ issue, link: linearLink }],
  })
})

it("answers everyone who is not an admin, and an unknown person, what an unknown address answers", async () => {
  const shape = ({ status, text }: { status: number; text: string }) => ({ status, text })
  const missing = shape(await post("/admin/data/nothing-here", { hideTeam: true }))
  expect(missing.status).toBe(404)
  for (const name of ["sentry", "posthog", "github", "intercom", "linear"])
    expect(shape(await service({ service: name }, person))).toEqual(missing)
  expect(shape(await service({ service: "sentry", email: "nobody@example.com" }))).toEqual(missing)
  expect(asked).toEqual([])
})

it("refuses a service it does not have", async () => {
  expect((await service({ service: "stripe" })).status).toBe(400)
  expect((await service({ service: "github", email: person })).status).toBe(400)
})

it("gives an admin's agent every service in the one overview call", async () => {
  const agent = adminAgent(
    pools,
    openAdminDesk(options, () => now),
  )(admin)?.admin
  const overview = await agent?.({ view: "overview", hideTeam: true })
  expect(overview).toMatchObject({
    people: 2,
    feedback: [{ email: person, link: linearLink }],
    sentry: { state: "live" },
    posthog: { state: "live" },
    github: { state: "live" },
    intercom: { state: "off" },
  })
  expect(await agent?.({ view: "person", email: person, hideTeam: true })).toMatchObject({
    feedback: [{ link: linearLink }],
    sentry: { state: "live" },
    posthog: { state: "live" },
    intercom: { state: "off" },
  })
})
