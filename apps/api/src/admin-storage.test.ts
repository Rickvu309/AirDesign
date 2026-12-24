import {
  adminRoutes,
  adminServiceRoute,
  adminStorageRoute,
  readAdminStorage,
  readStorageSignals,
} from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import { adminAgent } from "./admin/admin-credits.js"
import { openAdminDesk, type AdminOptions } from "./admin/admin-data.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const admin = "storage-admin@example.com"
const person = "storage-person@example.com"
const other = "storage-other@example.com"
const start = Date.UTC(2026, 11, 24, 12)
const minute = 60_000

let now = start
let down = false
const queries: string[] = []

const options: AdminOptions = {
  settings: {
    emails: [admin],
    sentry: undefined,
    posthog: { key: "phx-not-real", project: "42", host: "https://us.posthog.com" },
    github: undefined,
    intercom: undefined,
    linear: undefined,
  },
  team: [admin],
  fetch: async (_url, init) => {
    const { query } = JSON.parse(String(init.body)) as { query: { query: string } }
    queries.push(query.query)
    if (down) return new Response(null, { status: 500 })
    if (query.query.includes("'space_used'"))
      return Response.json({
        results: [
          ["2026-12-23T09:00:00Z", 300_000_000, 200_000_000, 40_000_000, 9_000_000],
          ["2026-12-24T09:00:00Z", 349_000_000, 240_000_000, 41_000_000, 9_500_000],
        ],
      })
    return Response.json({
      results: [["thread_delay", 900], ...Array.from({ length: 14 }, (_, at) => [`event_${String(at)}`, 10])],
    })
  },
}

const cookies: Record<string, string> = {}
let base = ""
let close = async () => undefined as void
let db: Client
let pools: { session: ReturnType<typeof openPool>; deck: ReturnType<typeof openPool> }

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "admin-storage-session")
  const deck = openPool(info.deck, "admin-storage-deck")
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
  db = new Client({ connectionString: info.admin })
  await db.connect()
  close = async () => {
    await db.query("delete from deck.media where key like 'storage-test/%'")
    await served.close()
    await listen.close()
    await session.end()
    await deck.end()
    await db.end()
  }
  for (const email of [admin, person, other]) cookies[email] = await signInByCode(base, mails, email)
  await hold(person, 3)
  await hold(other, 2)
  await hold(admin, 1)
}, 120_000)

beforeEach(() => {
  now += 60 * minute
  down = false
  queries.length = 0
})

afterAll(() => close())

async function hold(account: string, files: number) {
  const { rows } = await db.query<{ id: string }>("select id from deck.doom where owner = $1", [account])
  const deck = rows[0]?.id ?? `storage-${account}`
  for (let at = 0; at < files; at += 1)
    await db.query("insert into deck.media (key, deck, sha256, bytes, account) values ($1, $2, $3, 2000000000, $4)", [
      `storage-test/${account}/${String(at)}`,
      deck,
      `${account}-${String(at)}`,
      account,
    ])
}

const post = (route: string, body: object, who = admin) => ask(base, "POST", route, body, cookies[who])
const storage = async () => {
  const answer = await post(adminStorageRoute.path, { hideTeam: true })
  expect(answer.status).toBe(200)
  return readAdminStorage(answer.json)!
}
const signals = async () =>
  readStorageSignals((await post(adminServiceRoute.path, { hideTeam: true, service: "storage" })).json)

it("answers the database's size, its tables and when it was counted, without asking a service", async () => {
  const answer = await storage()
  expect(answer.at).toBe(new Date(now).toISOString())
  expect(answer.database).toBeGreaterThan(1_000_000)
  expect(answer.tables.map(({ name }) => name)).toEqual(expect.arrayContaining(["deck.doom_edit", "session.account"]))
  expect(answer.originals).toMatchObject({ files: 6, bytes: 12_000_000_000, unused: { files: 6 } })
  expect(queries).toEqual([])
})

it("lists who stores most with the team counted too", async () => {
  const { people } = await storage()
  expect(people.slice(0, 3)).toEqual([
    { email: person, name: expect.any(String), team: false, bytes: 6_000_000_000 },
    { email: other, name: expect.any(String), team: false, bytes: 4_000_000_000 },
    { email: admin, name: expect.any(String), team: true, bytes: 2_000_000_000 },
  ])
})

it("keeps one count for 15 minutes, says its age, and then counts again", async () => {
  const first = await storage()
  now += 14 * minute
  expect(await storage()).toEqual(first)
  now += 2 * minute
  expect((await storage()).at).toBe(new Date(now).toISOString())
})

it("counts once for two readers at the same moment", async () => {
  const [one, two] = await Promise.all([storage(), storage()])
  expect(one).toEqual(two)
})

it("stops a count that waits too long, and the next one works", async () => {
  const desk = openAdminDesk({ ...options, countWait: 150 }, () => now, [])
  const read = () => adminAgent(pools, desk)(admin)!.admin({ view: "storage", hideTeam: true })
  await db.query("begin")
  try {
    await db.query("lock table deck.doom_edit in access exclusive mode")
    await expect(read()).rejects.toThrow(/timeout/)
  } finally {
    await db.query("rollback")
  }
  expect(await read()).toMatchObject({ database: expect.any(Number) })
  const { rows } = await pools.deck.query<{ statement_timeout: string }>("show statement_timeout")
  expect(rows[0]?.statement_timeout).toBe("0")
})

it("answers the stored readings by day and the events against the free allowance", async () => {
  const answer = await signals()
  if (answer?.state !== "live") throw new Error("not live")
  expect(answer.data.readings.map(({ at, database }) => [at, database])).toEqual([
    ["2026-12-23T09:00:00.000Z", 300_000_000],
    ["2026-12-24T09:00:00.000Z", 349_000_000],
  ])
  expect(answer.data.at).toBe(new Date(now).toISOString())
  expect(answer.data.events).toMatchObject({ days: 30, total: 1_040, free: 2_000_000 })
  expect(answer.data.events.names).toHaveLength(12)
  expect(answer.data.events.names[0]).toEqual({ name: "thread_delay", count: 900 })
  expect(queries).toHaveLength(2)
})

it("still answers the count when the stored readings cannot be reached", async () => {
  down = true
  expect(await signals()).toMatchObject({ state: "unreachable", reason: "down" })
  expect((await storage()).database).toBeGreaterThan(0)
})

it("gives an admin's agent the same numbers in one call", async () => {
  const desk = openAdminDesk(options, () => now, [])
  const agent = adminAgent(pools, desk)(admin)!
  const { took: _took, ...page } = await storage()
  expect(await agent.admin({ view: "storage", hideTeam: true })).toMatchObject({
    originals: page.originals,
    people: page.people,
    posthog: { state: "live", data: { events: { total: 1_040 } } },
  })
  expect(adminAgent(pools, desk)(person)).toBeUndefined()
})

it("answers everyone who is not an admin what an unknown address answers", async () => {
  const shape = ({ status, text }: { status: number; text: string }) => ({ status, text })
  const missing = shape(await post("/admin/data/nothing-here", { hideTeam: true }, person))
  expect(missing.status).toBe(404)
  expect(shape(await post(adminStorageRoute.path, { hideTeam: true }, person))).toEqual(missing)
  expect(shape(await post(adminServiceRoute.path, { hideTeam: true, service: "storage" }, person))).toEqual(missing)
  expect((await post(adminRoutes.overview.path, { hideTeam: true })).status).toBe(200)
})
