import { createHash, randomBytes } from "node:crypto"

import { airaTools, countryHeader, signInRoutes, type ModelMessage } from "@airdesign/catalog"
import { bytesOf } from "@airdesign/doom"
import { allowance } from "@airdesign/usage"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import { airaMaxTokens, airaMessages } from "./aira/aira.js"
import { airaSystems } from "./aira/aira-systems.js"
import { Replay } from "./testing/aira-replay.js"
import { ask, browser, cookieFrom, postgresInfo, serve } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { readSignInMail } from "./account/testing/read-sign-in-mail.js"

const deck = "airadeck"
const asked: readonly ModelMessage[] = [{ role: "user", content: "How should slide two open?" }]
const vietnam = { [countryHeader]: "VN" }
const nano = 1_000_000_000
const mails: Mail[] = []
const replay = new Replay()
const bases = { main: "", ceiled: "" }
let admin = new Client()
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "aira-shared-session")
  const decks = openPool(info.deck, "aira-shared-deck")
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin, application_name: "aira-shared-admin" })
  await admin.connect()
  const served = (limits?: { allowance: number; countries: boolean; ceiling: number }) =>
    serve({
      publicOrigin: "https://app.example",
      siteOrigin: "https://site.example",
      session,
      deck: decks,
      listen,
      now: () => Date.UTC(2026, 10, 11, 12),
      send: async (mail) => void mails.push(mail),
      aira: {
        on: true,
        key: "test-key-not-real",
        secret: "test-user-secret-not-real-0123456789abcdef",
        transport: replay.transport,
        log: () => {},
        ...(limits === undefined ? {} : { limits }),
      },
    })
  const main = await served()
  const ceiled = await served({ allowance, countries: true, ceiling: 1 })
  bases.main = main.base
  bases.ceiled = ceiled.base
  close = async () => {
    await main.close()
    await ceiled.close()
    await listen.close()
    await admin.end()
    await session.end()
    await decks.end()
  }
})

afterAll(async () => {
  await close()
})

beforeEach(() => {
  replay.play({ name: "turn.sse" })
})

async function signIn(email: string) {
  const asker = browser()
  await asker.ask(bases.main, "POST", signInRoutes.email.path, { email })
  const { code } = readSignInMail(mails.find((mail) => mail.to === email)?.text ?? "")
  const cookie = cookieFrom((await asker.ask(bases.main, "POST", signInRoutes.code.path, { email, code })).headers)
  if (cookie === undefined) throw new Error("cookie")
  return { email, cookie }
}

const turn = (account: { cookie: string }, base = bases.main) =>
  ask(base, "POST", "/aira/turn", { deck, messages: asked }, account.cookie, vietnam)

const heldCeiling =
  (bytesOf(airaSystems.deck) +
    bytesOf(JSON.stringify(airaTools)) +
    bytesOf(JSON.stringify(airaMessages(deck, "deck", asked))) +
    64) *
    2_500 +
  airaMaxTokens * 10_000

const hashed = (value: string) => createHash("sha256").update(value).digest("hex")

const spendAlmostAll = async (email: string, mailbox: string) => {
  await admin.query(
    "insert into session.aira_ledger (email, spent, monday, mailbox) values ($1, $2, '2026-11-09T00:00:00Z', $3)",
    [email, allowance - heldCeiling + 1, mailbox],
  )
  await admin.query(
    "insert into session.aira_spend (monday, who, box, spent, since) values ('2026-11-09T00:00:00Z', $1, $2, $3, '-infinity')",
    [hashed(email), hashed(mailbox), allowance - heldCeiling + 1],
  )
}

it("counts every address of one Gmail mailbox against one weekly allowance", async () => {
  const box = `aira${randomBytes(6).toString("hex")}`
  const first = await signIn(`${box}+one@gmail.com`)
  await spendAlmostAll(first.email, `${box}@gmail.com`)
  const second = await signIn(`${box.slice(0, 4)}.${box.slice(4)}+two@googlemail.com`)
  const refused = await turn(second)
  expect(refused.status).toBe(402)
  expect(refused.json).toMatchObject({
    ok: false,
    refusal: "allowance",
    usage: { used: (allowance - heldCeiling + 1) / nano },
  })
})

it("keeps two plus addresses at another domain as two allowances", async () => {
  const box = `aira${randomBytes(6).toString("hex")}`
  const first = await signIn(`${box}+one@example.com`)
  await spendAlmostAll(first.email, first.email)
  expect((await turn(await signIn(`${box}+two@example.com`))).status).toBe(200)
})

it("tells every account its week is spent once the shared spend reaches the server's ceiling, before calling the model", async () => {
  const account = await signIn(`aira${randomBytes(6).toString("hex")}@example.com`)
  const calls = replay.calls.length
  const refused = await turn(account, bases.ceiled)
  expect(refused.status).toBe(402)
  expect(refused.json).toMatchObject({ ok: false, refusal: "allowance", usage: { used: allowance / nano } })
  expect(replay.calls.length).toBe(calls)
})
