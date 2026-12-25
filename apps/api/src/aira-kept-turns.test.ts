import { randomBytes } from "node:crypto"

import { countryHeader, keptHeader, type ModelMessage } from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { Replay } from "./testing/aira-replay.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"

const vietnam = { [countryHeader]: "VN" }
const deck = "airadeck"
const first: readonly ModelMessage[] = [{ role: "user", content: "How should slide two open?" }]
const rest: readonly ModelMessage[] = [
  { role: "assistant", content: [{ type: "text", text: "Lead with the claim." }] },
  { role: "user", content: "Shorter." },
]

const mails: Mail[] = []
const replay = new Replay()
let base = ""
let session: Sql = openPool("postgres://session@127.0.0.1/api")
let admin = new Client()
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  session = openPool(info.session, "aira-kept-session")
  const deckPool = openPool(info.deck, "aira-kept-deck")
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin, application_name: "aira-kept-admin" })
  await admin.connect()
  const served = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck: deckPool,
    listen,
    send: async (mail) => {
      mails.push(mail)
    },
    aira: {
      on: true,
      key: "test-key-not-real",
      secret: "test-user-secret-not-real-0123456789abcdef",
      transport: replay.transport,
      log: () => {},
    },
  })
  base = served.base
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

async function signIn() {
  const email = `airakept${randomBytes(6).toString("hex")}@example.com`
  const cookie = await signInByCode(base, mails, email)
  const turn = (body: Record<string, unknown>) => {
    replay.play({ name: "turn.sse" })
    return ask(base, "POST", "/aira/turn", { deck, ...body }, cookie, vietnam)
  }
  const spent = async () => {
    const found = await admin.query("select id from session.aira_turn where email = $1", [email])
    return found.rows.length
  }
  return { turn, spent }
}

it("gives the model the same call for the new messages alone as for the whole conversation", async () => {
  const { turn } = await signIn()
  const opened = await turn({ messages: first })
  const after = opened.headers[keptHeader]
  expect(after).toMatch(/\S/u)
  expect((await turn({ messages: [...first, ...rest] })).status).toBe(200)
  const whole = replay.calls.at(-1)?.call
  expect((await turn({ after, messages: rest })).status).toBe(200)
  expect(JSON.stringify(replay.calls.at(-1)?.call)).toBe(JSON.stringify(whole))
})

it("tells another account only that nothing is kept, and calls and charges nothing", async () => {
  const owner = await signIn()
  const other = await signIn()
  const after = (await owner.turn({ messages: first })).headers[keptHeader]
  const calls = replay.calls.length
  const stolen = await other.turn({ after, messages: rest })
  const unknown = await other.turn({ after: "never-kept", messages: rest })
  expect([stolen.status, stolen.json]).toEqual([412, { ok: false, refusal: "after" }])
  expect([unknown.status, unknown.json]).toEqual([stolen.status, stolen.json])
  expect(replay.calls.length).toBe(calls)
  expect(await other.spent()).toBe(0)
  expect(await owner.spent()).toBe(1)
})

it("checks the joined conversation as strictly as a whole one", async () => {
  const { turn } = await signIn()
  const after = (await turn({ messages: first })).headers[keptHeader]
  expect((await turn({ after, messages: [{ role: "user", content: "No reply between" }] })).status).toBe(400)
  expect((await turn({ after, messages: "Shorter." })).status).toBe(412)
})
