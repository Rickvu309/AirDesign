import { randomBytes } from "node:crypto"

import { countryHeader } from "@airdesign/catalog"
import { askCeiling } from "@airdesign/usage"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import { airaMaxTokens, staleTurn } from "./aira/aira.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { Replay } from "./testing/aira-replay.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"

const vietnam = { [countryHeader]: "VN" }
const body = { deck: "airadeck", messages: [{ role: "user", content: "How should slide two open?" }] }
const counted = 2_000
const wednesday = Date.UTC(2026, 10, 11, 12)
const charges = {
  "claude-haiku-5-5": 412 * 100 + 57 * 500 + 200 * 125 + 100 * 10,
  "claude-sonnet-5-6": 412 * 2_000 + 57 * 10_000 + 200 * 2_500 + 100 * 100,
  "claude-opus-5-5": 412 * 4_000 + 57 * 20_000 + 200 * 5_000 + 100 * 200,
  "claude-opus-5-6": 412 * 4_000 + 57 * 20_000 + 200 * 5_000 + 100 * 200,
}
type Model = keyof typeof charges
const models = Object.keys(charges) as Model[]

const mails: Mail[] = []
const replay = new Replay()
const admin = { client: new Client() }
let clock = wednesday
let bases: ReadonlyMap<Model, string> = new Map()
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "aira-turn-prices-session")
  const deck = openPool(info.deck, "aira-turn-prices-deck")
  const listen = new DeckListen(info.listen)
  admin.client = new Client({ connectionString: info.admin, application_name: "aira-turn-prices-admin" })
  await admin.client.connect()
  const servers = await Promise.all(
    models.map(async (model) => {
      const served = await serve({
        publicOrigin: "https://app.example",
        siteOrigin: "https://site.example",
        session,
        deck,
        listen,
        now: () => clock,
        send: async (mail) => {
          mails.push(mail)
        },
        aira: {
          on: true,
          key: "test-key-not-real",
          secret: "test-user-secret-not-real-0123456789abcdef",
          model,
          transport: replay.transport,
          count: replay.count,
          log: () => {},
        },
      })
      return { model, served }
    }),
  )
  bases = new Map(servers.map(({ model, served }) => [model, served.base]))
  close = async () => {
    await Promise.all(servers.map(({ served }) => served.close()))
    await listen.close()
    await admin.client.end()
    await session.end()
    await deck.end()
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

const baseOf = (model: Model) => bases.get(model) ?? ""

async function signIn() {
  const email = `airaprices${randomBytes(6).toString("hex")}@example.com`
  return { email, cookie: await signInByCode(baseOf("claude-opus-5-5"), mails, email) }
}

async function turnsOf(email: string) {
  const { rows } = await admin.client.query<{ outcome: string; charged: string; ceiling: string }>(
    "select outcome, charged, ceiling from session.aira_turn where email = $1 order by started, id",
    [email],
  )
  return rows
}

it.each(models)("holds and charges a turn at the prices of %s when that model ran it", async (model) => {
  const { email, cookie } = await signIn()
  expect((await ask(baseOf(model), "POST", "/aira/turn", body, cookie, vietnam)).status).toBe(200)
  expect(await turnsOf(email)).toEqual([
    { outcome: "settled", charged: String(charges[model]), ceiling: String(askCeiling(model, counted, airaMaxTokens)) },
  ])
})

it.each([
  ["claude-opus-5-5", "claude-haiku-5-5"],
  ["claude-haiku-5-5", "claude-opus-5-5"],
  ["claude-sonnet-5-6", "claude-haiku-5-5"],
] satisfies [Model, Model][])(
  "closes a turn %s left open at its own prices once a release runs %s",
  async (before, after) => {
    const { email, cookie } = await signIn()
    replay.play({ name: "turn.sse", holdAfter: 2 })
    const reached = replay.hold()
    const first = ask(baseOf(before), "POST", "/aira/turn", body, cookie, vietnam)
    await reached
    replay.play({ name: "turn.sse" })
    clock = wednesday + staleTurn
    expect((await ask(baseOf(after), "POST", "/aira/turn", body, cookie, vietnam)).status).toBe(200)
    replay.release()
    expect((await first).status).toBe(200)
    const left = String(askCeiling(before, counted, airaMaxTokens))
    expect(await turnsOf(email)).toEqual([
      { outcome: "dropped", charged: left, ceiling: left },
      {
        outcome: "settled",
        charged: String(charges[after]),
        ceiling: String(askCeiling(after, counted, airaMaxTokens)),
      },
    ])
  },
)
