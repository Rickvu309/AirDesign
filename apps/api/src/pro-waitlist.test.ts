import { createHash, randomBytes } from "node:crypto"

import { forwardSecretHeader, visitorAddressHeader, waitlistRoutes } from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import { ask, postgresInfo, serve } from "./testing/harness.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"
import type { Signal, Track } from "./signals/signals.js"
import { waitlistCaps, waitlistReport } from "./waitlist/waitlist.js"

const publicOrigin = "https://app.example"
const siteOrigin = "https://site.example"
const proxySecret = "forward-secret-test-value-12345"
const mails: Mail[] = []
const tracked: { readonly email: string | undefined; readonly signal: Signal }[] = []
let proxied = ""
let direct = ""
let admin = new Client()
let session: Sql = admin
let close = async () => {}

const address = (local = "ada") => `${local}${randomBytes(4).toString("hex")}@example.com`
const fromSite = { origin: siteOrigin, "sec-fetch-site": "same-site" }
const visitor = (ip: string) => ({ ...fromSite, [forwardSecretHeader]: proxySecret, [visitorAddressHeader]: ip })

const track: Track = (email, signal) => {
  tracked.push({ email, signal })
}

beforeAll(async () => {
  const info = await postgresInfo()
  session = openPool(info.session, "pro-waitlist")
  const deck = openPool(info.deck, "pro-waitlist-deck")
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const shared = {
    session,
    deck,
    listen,
    publicOrigin,
    siteOrigin,
    track,
    send: async (mail: Mail) => {
      mails.push(mail)
    },
  }
  const behindProxy = await serve({ ...shared, forwardSecret: proxySecret })
  const alone = await serve(shared)
  proxied = behindProxy.base
  direct = alone.base
  close = async () => {
    await behindProxy.close()
    await alone.close()
    await listen.close()
    await Promise.all([session.end(), deck.end(), admin.end()])
  }
})

afterAll(async () => {
  await close()
})

beforeEach(async () => {
  tracked.length = 0
  await admin.query("delete from session.waitlist_ask")
  await admin.query("delete from session.waitlist")
})

const join = (email: unknown, headers: Record<string, string> = fromSite, base = direct) =>
  ask(base, "POST", waitlistRoutes.join.path, { email }, undefined, headers)
const leave = (token: unknown, headers: Record<string, string> = fromSite) =>
  ask(direct, "POST", waitlistRoutes.leave.path, { token }, undefined, headers)

async function stored(): Promise<{ email: string; leave: string }[]> {
  return (
    await admin.query<{ email: string; leave: string }>("select email, leave from session.waitlist order by joined")
  ).rows
}

function tokenOf(reply: { readonly json: unknown }): string {
  const { token } = reply.json as { token?: unknown }
  if (typeof token !== "string") throw new Error("no token")
  return token
}

it("keeps the address the way sign-in writes it, and only a hash of the leave token", async () => {
  const email = address("Ada")
  const joined = await join(`  ${email.toUpperCase()} `)
  expect(joined.status).toBe(200)
  const token = tokenOf(joined)
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
  expect(await stored()).toEqual([
    { email: email.toLowerCase(), leave: createHash("sha256").update(token).digest("hex") },
  ])
})

it("answers an address already on the list exactly as a new one", async () => {
  const email = address()
  const first = await join(email)
  const again = await join(email)
  expect(again.status).toBe(first.status)
  expect(Object.keys(again.json as object)).toEqual(Object.keys(first.json as object))
  expect(tokenOf(again)).not.toBe(tokenOf(first))
  const lines: string[] = []
  await waitlistReport(session, true, (line) => lines.push(line))
  expect(lines[0]).toBe("1 address on the Pro waitlist (2 joins).")
  expect(lines.slice(1).map((line) => line.split("  ")[1])).toEqual([email])
})

it("refuses a bad address with a field refusal and keeps nothing", async () => {
  for (const email of [
    "not an address",
    "",
    `${"a".repeat(10_000)}@example.com`,
    "ada\n@example.com",
    "<b>@example.com",
    7,
  ]) {
    const refused = await join(email)
    expect(refused.status).toBe(400)
    expect(refused.json).toEqual({ ok: false, refusal: "field" })
  }
  expect(await stored()).toEqual([])
})

it("removes a join only with its own token, and a replay or a wrong token changes nothing", async () => {
  const person = address()
  const kept = tokenOf(await join(person))
  const strangers = tokenOf(await join(person))
  const other = tokenOf(await join(address("other")))
  expect((await leave(strangers)).json).toEqual({ ok: true })
  expect((await stored()).map((row) => row.email).filter((email) => email === person)).toHaveLength(1)
  expect((await leave(strangers)).json).toEqual({ ok: true })
  expect((await leave(randomBytes(32).toString("base64url"))).json).toEqual({ ok: true })
  expect(await stored()).toHaveLength(2)
  for (const wrong of ["short", `${kept}x`, kept.replace(/./, "!"), 1]) expect((await leave(wrong)).status).toBe(400)
  expect(await stored()).toHaveLength(2)
  expect((await leave(kept)).json).toEqual({ ok: true })
  expect((await leave(other)).json).toEqual({ ok: true })
  expect(await stored()).toEqual([])
})

it("refuses posts from another site or a sibling host, and posts that are not JSON", async () => {
  const email = address()
  const forged = [
    await join(email, { origin: "https://evil.example" }),
    await join(email, { origin: "https://sibling.site.example", "sec-fetch-site": "same-site" }),
    await join(email, { origin: "null" }),
    await join(email, { "sec-fetch-site": "cross-site" }),
  ]
  expect(forged.map((reply) => [reply.status, reply.json])).toEqual(
    forged.map(() => [403, { ok: false, refusal: "origin" }]),
  )
  const plain = await fetch(`${direct}${waitlistRoutes.join.path}`, {
    method: "POST",
    headers: { "content-type": "text/plain", ...fromSite },
    body: JSON.stringify({ email }),
  })
  expect(plain.status).toBe(400)
  for (const path of [waitlistRoutes.join.path, waitlistRoutes.leave.path]) {
    const broken = await fetch(`${direct}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...fromSite },
      body: "{not json",
      signal: AbortSignal.timeout(5_000),
    })
    expect([path, broken.status, await broken.json()]).toEqual([path, 400, { ok: false, refusal: "field" }])
  }
  const token = tokenOf(await join(email))
  const forgedLeave = await leave(token, { origin: "https://sibling.site.example", "sec-fetch-site": "same-site" })
  expect(forgedLeave.status).toBe(403)
  expect(await stored()).toHaveLength(1)
})

it("caps joins per visitor with the minutes to wait, while other visitors still join", async () => {
  for (let index = 0; index < waitlistCaps.perVisitor; index += 1)
    expect((await join(address(), visitor("203.0.113.5"), proxied)).status).toBe(200)
  const refused = [] as number[]
  for (let index = 0; index < 20; index += 1)
    refused.push((await join(address(), visitor("203.0.113.5"), proxied)).status)
  expect(refused).toEqual(refused.map(() => 429))
  const busy = await join(address(), visitor("203.0.113.5"), proxied)
  expect(busy.json).toEqual({ ok: false, refusal: "busy", minutes: 60 })
  expect((await join(address(), visitor("198.51.100.7"), proxied)).status).toBe(200)
  expect(await stored()).toHaveLength(waitlistCaps.perVisitor + 1)
})

it("counts every visitor the front does not vouch for together, and everyone under one high backstop", async () => {
  await admin.query("insert into session.waitlist_ask (source) select '' from generate_series(1, $1::int)", [
    waitlistCaps.unvouched - 1,
  ])
  expect((await join(address())).status).toBe(200)
  expect((await join(address())).status).toBe(429)
  expect((await join(address(), visitor("198.51.100.7"), proxied)).status).toBe(200)
  await admin.query("delete from session.waitlist_ask")
  await admin.query("insert into session.waitlist_ask (source) select 'x' || n from generate_series(1, $1::int) n", [
    waitlistCaps.everyone - 1,
  ])
  expect((await join(address(), visitor("198.51.100.8"), proxied)).status).toBe(200)
  expect((await join(address(), visitor("198.51.100.9"), proxied)).status).toBe(429)
})

it("forgets visitor counts after the hour, so the ask log cannot grow", async () => {
  await admin.query(
    "insert into session.waitlist_ask (source, asked) select '', now() - interval '61 minutes' from generate_series(1, 500)",
  )
  expect((await join(address())).status).toBe(200)
  expect((await admin.query("select count(*)::int as rows from session.waitlist_ask")).rows).toEqual([{ rows: 1 }])
})

it("sends one count-only event per join and per real leave, with no address", async () => {
  const email = address()
  const token = tokenOf(await join(email))
  await join("bad")
  await leave(token)
  await leave(token)
  expect(tracked).toEqual([
    { email: undefined, signal: { event: "pro_waitlist_joined", properties: {} } },
    { email: undefined, signal: { event: "pro_waitlist_left", properties: {} } },
  ])
  expect(JSON.stringify(tracked)).not.toContain(email.split("@")[0])
  expect(mails).toEqual([])
})

it("prints counts by default, and each address on its own escaped line only when asked", async () => {
  await join(address("first"))
  await admin.query("insert into session.waitlist (leave, email) values ($1, $2)", [
    "f".repeat(64),
    "evil\u001b[2J\n2026-01-01 00:00 UTC  forged@example.com‮",
  ])
  const counts: string[] = []
  await waitlistReport(session, false, (line) => counts.push(line))
  expect(counts).toEqual(["2 addresses on the Pro waitlist (2 joins)."])
  const lines: string[] = []
  await waitlistReport(session, true, (line) => lines.push(line))
  expect(lines).toHaveLength(3)
  expect(lines[2]).toMatch(/UTC {2}evil\\u\{1b\}\[2J\\u\{a\}2026-01-01 00:00 UTC {2}forged@example\.com\\u\{202e\}$/)
  for (const line of lines) expect(line).toMatch(/^[\x20-\x7e]*$/)
})
