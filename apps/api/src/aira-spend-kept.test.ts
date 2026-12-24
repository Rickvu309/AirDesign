import { createHash, randomBytes } from "node:crypto"

import {
  accountRoutes,
  airaRoutes,
  airaTools,
  countryHeader,
  doomRoutes,
  shareRoutes,
  signInRoutes,
  type ModelMessage,
} from "@airdesign/catalog"
import { bytesOf } from "@airdesign/doom"
import { allowance } from "@airdesign/usage"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import { airaMaxTokens, airaMessages } from "./aira/aira.js"
import { airaSystems } from "./aira/aira-systems.js"
import { Replay } from "./testing/aira-replay.js"
import { ask, browser, cookieFrom, postgresInfo, serve } from "./testing/harness.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"
import { readSignInMail } from "./account/testing/read-sign-in-mail.js"

const deck = "airadeck"
const asked: readonly ModelMessage[] = [{ role: "user", content: "How should slide two open?" }]
const vietnam = { [countryHeader]: "VN" }
const nano = 1_000_000_000
const day = 86_400_000
const mails: Mail[] = []
const replay = new Replay()
let admin = new Client()
let session: Sql | undefined
let decks: Sql | undefined
let listen: DeckListen | undefined
const closers: (() => Promise<void>)[] = []

beforeAll(async () => {
  const info = await postgresInfo()
  session = openPool(info.session, "aira-kept-session")
  decks = openPool(info.deck, "aira-kept-deck")
  listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin, application_name: "aira-kept-admin" })
  await admin.connect()
})

afterAll(async () => {
  for (const close of closers) await close()
  await listen?.close()
  await admin.end()
  await session?.end()
  await decks?.end()
})

beforeEach(() => {
  replay.play({ name: "turn.sse" })
})

async function served(now: number, ceiling: number): Promise<string> {
  if (session === undefined || decks === undefined || listen === undefined) throw new Error("pools")
  const started = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck: decks,
    listen,
    now: () => now,
    send: async (mail) => void mails.push(mail),
    aira: {
      on: true,
      key: "test-key-not-real",
      secret: "test-user-secret-not-real-0123456789abcdef",
      transport: replay.transport,
      log: () => {},
      limits: { allowance, countries: true, ceiling },
    },
  })
  closers.push(started.close)
  return started.base
}

async function signIn(base: string, email: string) {
  const asker = browser()
  const before = mails.length
  await asker.ask(base, "POST", signInRoutes.email.path, { email })
  const mail = mails.slice(before).find((sent) => sent.to === email)
  const { code } = readSignInMail(mail?.text ?? "")
  const cookie = cookieFrom((await asker.ask(base, "POST", signInRoutes.code.path, { email, code })).headers)
  if (cookie === undefined) throw new Error("cookie")
  return { email, cookie }
}

const turn = (base: string, account: { cookie: string }) =>
  ask(base, "POST", airaRoutes.turn.path, { deck, messages: asked }, account.cookie, vietnam)

const madeAt = (email: string, at: Date | "-infinity") =>
  admin.query("update session.account set created = $2 where email = $1", [email, at])
const established = (email: string) => madeAt(email, "-infinity")

const heldCeiling =
  (bytesOf(airaSystems.deck) +
    bytesOf(JSON.stringify(airaTools)) +
    bytesOf(JSON.stringify(airaMessages(deck, "deck", asked))) +
    64) *
    2_500 +
  airaMaxTokens * 10_000

const hashed = (value: string) => createHash("sha256").update(value).digest("hex")

function mondayOf(now: number): Date {
  const at = new Date(now)
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() - ((at.getUTCDay() + 6) % 7)))
}

it("keeps a deleted account's Aira spend against its mailbox, its next account and the shared ceiling until Monday", async () => {
  const now = Date.UTC(2031, 2, 12, 12)
  const base = await served(now, allowance)
  const box = `kept${randomBytes(6).toString("hex")}`
  const first = await signIn(base, `${box}+one@gmail.com`)
  await established(first.email)
  await admin.query("insert into session.aira_ledger (email, spent, monday, mailbox) values ($1, $2, $3, $4)", [
    first.email,
    allowance - heldCeiling,
    mondayOf(now),
    `${box}@gmail.com`,
  ])
  expect((await turn(base, first)).status).toBe(200)
  const found = await admin.query<{ spent: string }>("select spent from session.aira_ledger where email = $1", [
    first.email,
  ])
  const spent = Number(found.rows[0]?.spent)
  expect(spent).toBeGreaterThan(allowance - heldCeiling)
  expect((await turn(base, first)).json).toMatchObject({ refusal: "allowance" })
  const deleted = await ask(base, "POST", accountRoutes.delete.path, { email: first.email }, first.cookie)
  expect(deleted.status).toBe(200)

  const again = await signIn(base, first.email)
  await madeAt(again.email, new Date(now))
  const usage = await ask(base, "POST", airaRoutes.usage.path, {}, again.cookie)
  expect(usage.json).toMatchObject({ usage: { used: spent / nano } })
  expect((await turn(base, again)).json).toMatchObject({ refusal: "allowance" })
  const sibling = await signIn(base, `${box.slice(0, 3)}.${box.slice(3)}+two@gmail.com`)
  await madeAt(sibling.email, new Date(now))
  expect((await turn(base, sibling)).json).toMatchObject({ refusal: "allowance" })
  const stranger = await signIn(base, `stranger${randomBytes(6).toString("hex")}@example.com`)
  await established(stranger.email)
  expect((await turn(base, stranger)).json).toMatchObject({ refusal: "allowance" })
})

it("gives accounts younger than a week a quarter of the shared ceiling and keeps the rest for older accounts", async () => {
  const now = Date.UTC(2031, 5, 11, 12)
  const ceiling = 8 * allowance
  const base = await served(now, ceiling)
  const monday = mondayOf(now)
  const wave = Array.from({ length: 2 }, () => `wave${randomBytes(6).toString("hex")}@example.com`)
  for (const email of wave) {
    await admin.query("insert into session.aira_spend (monday, who, box, spent, since) values ($1, $2, $2, $3, $4)", [
      monday,
      hashed(email),
      allowance - 1,
      new Date(now - day),
    ])
  }
  const old = await signIn(base, `old${randomBytes(6).toString("hex")}@example.com`)
  await established(old.email)
  expect((await turn(base, old)).status).toBe(200)
  await ask(base, "POST", accountRoutes.delete.path, { email: old.email }, old.cookie)
  const back = await signIn(base, old.email)
  await madeAt(back.email, new Date(now))

  const fresh = await signIn(base, `fresh${randomBytes(6).toString("hex")}@example.com`)
  await madeAt(fresh.email, new Date(now - day))
  const calls = replay.calls.length
  const refused = await turn(base, fresh)
  expect(refused.status).toBe(402)
  expect(refused.json).toMatchObject({ ok: false, refusal: "newcomers", usage: { used: 0 } })
  expect(replay.calls.length).toBe(calls)

  const owner = await signIn(base, `owner${randomBytes(6).toString("hex")}@example.com`)
  await established(owner.email)
  const shared = `shared${randomBytes(4).toString("hex")}`
  await ask(base, "POST", doomRoutes.create.path, { deck: shared }, owner.cookie)
  const invited = `invited${randomBytes(6).toString("hex")}@example.com`
  const invite = await ask(
    base,
    "POST",
    shareRoutes.share.path,
    { deck: shared, email: invited, role: "can-edit" },
    owner.cookie,
  )
  expect(invite.status).toBe(200)
  const before = await admin.query("select 1 from session.account where email = $1", [invited])
  expect(before.rows).toEqual([])
  const guest = await signIn(base, invited)
  const made = await admin.query<{ fresh: boolean }>(
    "select created > now() - interval '1 minute' as fresh from session.account where email = $1",
    [invited],
  )
  expect(made.rows[0]?.fresh).toBe(true)
  await madeAt(guest.email, new Date(now - day))
  expect((await turn(base, guest)).json).toMatchObject({ refusal: "newcomers" })

  expect((await turn(base, owner)).status).toBe(200)
  expect((await turn(base, back)).status).toBe(200)
})

it("forgets a past week's kept spend at the first usage read of the next week, with no Aira turn", async () => {
  const now = Date.UTC(2031, 8, 10, 12)
  const base = await served(now, allowance)
  const gone = `gone${randomBytes(6).toString("hex")}@example.com`
  await admin.query("insert into session.aira_spend (monday, who, box, spent, since) values ($1, $2, $2, $3, $4)", [
    new Date(mondayOf(now).getTime() - 7 * day),
    hashed(gone),
    allowance,
    new Date(now - 30 * day),
  ])
  const reader = await signIn(base, `reader${randomBytes(6).toString("hex")}@example.com`)
  expect((await ask(base, "POST", airaRoutes.usage.path, {}, reader.cookie)).status).toBe(200)
  const left = await admin.query("select 1 from session.aira_spend where who = $1", [hashed(gone)])
  expect(left.rows).toEqual([])
})
