import { randomBytes } from "node:crypto"

import { airaTools, countryHeader, type ModelMessage } from "@airdesign/catalog"
import { bytesOf } from "@airdesign/doom"
import { allowance } from "@airdesign/usage"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import { airaMaxTokens, airaMessages, staleTurn } from "./aira/aira.js"
import { airaSystems } from "./aira/aira-systems.js"
import { Replay } from "./testing/aira-replay.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"

const fakeKey = "test-key-not-real"
const vietnam = { [countryHeader]: "VN" }
const deck = "airadeck"
const asked: readonly ModelMessage[] = [{ role: "user", content: "How should slide two open?" }]
const turnCharge = 1_904_000
const counted = 2_000
const countedHold = counted * 2_500 + airaMaxTokens * 10_000
const bytesHold =
  (bytesOf(airaSystems.deck) +
    bytesOf(JSON.stringify(airaTools)) +
    bytesOf(JSON.stringify(airaMessages(deck, "deck", asked))) +
    64) *
    2_500 +
  airaMaxTokens * 10_000
const wednesday = Date.UTC(2026, 10, 11, 12)

type Account = { readonly email: string; readonly cookie: string }

const mails: Mail[] = []
const replay = new Replay()
let clock = wednesday
let main = ""
let session: Sql = openPool("postgres://session@127.0.0.1/api")
let admin = new Client()
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  session = openPool(info.session, "aira-prompt-ceiling-session")
  const deckPool = openPool(info.deck, "aira-prompt-ceiling-deck")
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin, application_name: "aira-prompt-ceiling-admin" })
  await admin.connect()
  const served = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck: deckPool,
    listen,
    now: () => clock,
    send: async (mail) => {
      mails.push(mail)
    },
    aira: {
      on: true,
      key: fakeKey,
      secret: "test-user-secret-not-real-0123456789abcdef",
      transport: replay.transport,
      count: replay.count,
      log: () => {},
    },
  })
  main = served.base
  close = async () => {
    await served.close()
    await listen.close()
    await admin.end()
    await session.end()
    await deckPool.end()
  }
})

afterAll(async () => {
  await close()
})

beforeEach(() => {
  clock = wednesday
  replay.play({ name: "turn.sse" })
  replay.countAs(counted)
})

async function signIn(): Promise<Account> {
  const email = `airaceiling${randomBytes(6).toString("hex")}@example.com`
  return { email, cookie: await signInByCode(main, mails, email) }
}

function turn(account: Account) {
  return ask(main, "POST", "/aira/turn", { deck, messages: asked }, account.cookie, vietnam)
}

async function spentBefore(account: Account, spent: number): Promise<void> {
  await admin.query("insert into session.aira_ledger (email, spent, monday) values ($1, $2, '2026-11-09T00:00:00Z')", [
    account.email,
    spent,
  ])
}

async function ledgerOf(account: Account) {
  const found = await admin.query<{ spent: string; hold: string; turn: string | null }>(
    "select spent, hold, turn from session.aira_ledger where email = $1",
    [account.email],
  )
  return found.rows[0]
}

async function turnsOf(account: Account) {
  const found = await admin.query<{ outcome: string; charged: string | null; ceiling: string }>(
    "select outcome, charged, ceiling from session.aira_turn where email = $1 order by started, id",
    [account.email],
  )
  return found.rows
}

it("counts the exact call it sends, with the same key, and holds those tokens at the cache-write price", async () => {
  const account = await signIn()
  expect((await turn(account)).status).toBe(200)
  expect(replay.counted.at(-1)?.call).toEqual(replay.calls.at(-1)?.call)
  expect(replay.counted.at(-1)?.key).toBe(fakeKey)
  expect(await turnsOf(account)).toEqual([
    { outcome: "settled", charged: String(turnCharge), ceiling: String(countedHold) },
  ])
})

it("starts a turn its bytes would refuse once its counted tokens fit what is left of the week", async () => {
  const account = await signIn()
  const spent = allowance - countedHold
  expect(spent + bytesHold).toBeGreaterThan(allowance)
  await spentBefore(account, spent)
  expect((await turn(account)).status).toBe(200)
  expect(await ledgerOf(account)).toEqual({ spent: String(spent + turnCharge), hold: "0", turn: null })
})

it("refuses a turn whose counted tokens do not fit what is left of the week, before calling the model", async () => {
  const account = await signIn()
  const spent = allowance - countedHold + 1
  await spentBefore(account, spent)
  const calls = replay.calls.length
  const reply = await turn(account)
  expect(reply.status).toBe(402)
  expect(reply.json).toMatchObject({ ok: false, refusal: "allowance" })
  expect(replay.calls.length).toBe(calls)
  expect(await turnsOf(account)).toEqual([])
  expect(await ledgerOf(account)).toEqual({ spent: String(spent), hold: "0", turn: null })
})

it("holds the call's bytes at the cache-write price when the model cannot count it", async () => {
  const account = await signIn()
  replay.countAs(undefined)
  expect((await turn(account)).status).toBe(200)
  expect(await turnsOf(account)).toEqual([
    { outcome: "settled", charged: String(turnCharge), ceiling: String(bytesHold) },
  ])
})

it("charges a turn left open past the stale window its whole counted hold", async () => {
  const account = await signIn()
  replay.play({ name: "turn.sse", holdAfter: 2 })
  const reached = replay.hold()
  const first = turn(account)
  await reached
  replay.play({ name: "turn.sse" })
  clock = wednesday + staleTurn
  expect((await turn(account)).status).toBe(200)
  replay.release()
  expect((await first).status).toBe(200)
  expect(await turnsOf(account)).toEqual([
    { outcome: "dropped", charged: String(countedHold), ceiling: String(countedHold) },
    { outcome: "settled", charged: String(turnCharge), ceiling: String(countedHold) },
  ])
})
