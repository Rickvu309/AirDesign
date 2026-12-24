import {
  adminRoutes,
  creditsRoutes,
  mcpRoutes,
  readAdminPerson,
  readAdminWaitlist,
  waitlistRoutes,
} from "@airdesign/catalog"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import type { AdminOptions } from "./admin/admin-data.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"

const day = 86_400_000
const now = Date.UTC(2026, 10, 11, 12)
const clock = { at: now }
const mails: Mail[] = []
const own = { origin: "https://site.example", "sec-fetch-site": "same-site" }
const options: AdminOptions = {
  settings: {
    emails: ["ana@example.com"],
    sentry: undefined,
    posthog: undefined,
    github: undefined,
    intercom: undefined,
    linear: undefined,
  },
  team: ["team@example.com"],
}
let admin = new Client()
let session: Sql = admin
let base = ""
let ana = ""
let bo = ""
let close = async () => {}

const iso = (at: number) => new Date(at).toISOString()

async function wait(email: string, joined: number, leave: string): Promise<void> {
  await admin.query("insert into session.waitlist (leave, email, joined) values ($1, $2, $3)", [
    leave.repeat(64),
    email,
    new Date(joined),
  ])
}

async function waitlist(hideTeam = true) {
  const read = readAdminWaitlist((await ask(base, "POST", adminRoutes.waitlist.path, { hideTeam }, ana)).json)
  if (read === undefined) throw new Error("The waitlist did not read")
  return read
}

const emails = async (hideTeam = true) => (await waitlist(hideTeam)).waiting.map((row) => row.email)

beforeAll(async () => {
  const info = await postgresInfo()
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  session = openPool(info.session, "admin-waitlist")
  const deck = openPool(info.deck, "admin-waitlist-deck")
  const listen = new DeckListen(info.listen)
  const served = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: own.origin,
    session,
    deck,
    listen,
    now: () => clock.at,
    send: async (mail) => {
      mails.push(mail)
    },
    admin: options,
  })
  base = served.base
  ana = await signInByCode(base, mails, "ana@example.com")
  bo = await signInByCode(base, mails, "bo@example.com")
  await admin.query("insert into session.account (email, name) values ('cy@example.com', 'Cy')")
  close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end(), admin.end()])
  }
}, 120_000)

afterAll(() => close())

beforeEach(async () => {
  clock.at = now
  await admin.query("delete from session.waitlist")
  await admin.query("delete from session.credits")
  await wait("bo@example.com", now - day, "a")
  await wait("bo@example.com", now - 5 * day, "b")
  await wait("new@example.com", now - 2 * day, "c")
  await wait("team@example.com", now, "d")
  await admin.query("insert into session.credits (email, waitlisted) values ('cy@example.com', true)")
})

it("shows each address once with its first date, and says which have no account", async () => {
  const { waiting, hidden } = await waitlist()
  expect(hidden).toBe(1)
  expect(waiting).toMatchObject([
    { email: "new@example.com", account: null, lists: [{ list: "pro", joined: iso(now - 2 * day) }] },
    { email: "bo@example.com", account: {}, lists: [{ list: "pro", joined: iso(now - 5 * day) }] },
    { email: "cy@example.com", account: { name: "Cy" }, lists: [{ list: "credits", joined: null }] },
  ])
  expect(await emails(false)).toEqual(["team@example.com", "new@example.com", "bo@example.com", "cy@example.com"])
})

it("dates a join of the credits waitlist once, on the list and on the person's page", async () => {
  expect((await ask(base, "POST", creditsRoutes.waitlist.path, {}, bo)).status).toBe(200)
  clock.at = now + day
  expect((await ask(base, "POST", creditsRoutes.waitlist.path, {}, bo)).status).toBe(200)
  const lists = [
    { list: "pro", joined: iso(now - 5 * day) },
    { list: "credits", joined: iso(now) },
  ]
  expect((await waitlist()).waiting[0]).toMatchObject({ email: "bo@example.com", lists })
  const person = async (email: string) =>
    readAdminPerson((await ask(base, "POST", adminRoutes.person.path, { hideTeam: true, email }, ana)).json)
  expect((await person("bo@example.com"))?.waiting).toEqual(lists)
  expect((await person("ana@example.com"))?.waiting).toEqual([])
})

it("drops an address as soon as it leaves", async () => {
  const joined = await ask(base, "POST", waitlistRoutes.join.path, { email: "gone@example.com" }, undefined, own)
  expect(await emails()).toContain("gone@example.com")
  const { token } = joined.json as { token: string }
  await ask(base, "POST", waitlistRoutes.leave.path, { token }, undefined, own)
  expect(await emails()).not.toContain("gone@example.com")
})

it("gives an admin's agent the same list, and no one else's agent anything", async () => {
  const answered = async (cookie: string, script: string) => {
    const client = new McpClient({ name: "airdesign-test", version: "0.0.0" })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), { requestInit: { headers: { cookie } } }),
    )
    const answer = await client.callTool({ name: "airdesign_execute", arguments: { script } })
    await client.close()
    return answer.structuredContent as Record<string, unknown>
  }
  const script = `admin({ view: "waitlist" })`
  expect((await answered(ana, script)).result).toEqual(await waitlist())
  const refused = await answered(bo, script)
  expect(refused.result).toBeUndefined()
  expect(JSON.stringify(refused).replaceAll("admin", "nimda")).toEqual(
    JSON.stringify(await answered(bo, script.replace("admin", "nimda"))),
  )
})
