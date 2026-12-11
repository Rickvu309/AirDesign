import { randomBytes } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { airaRoutes } from "@airdesign/catalog"
import { allowance } from "@airdesign/usage"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { Replay } from "./testing/aira-replay.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { selfHostEnvironment } from "./platform/self-host-environment.js"
import { readStartSettings } from "./platform/start-settings.js"

const origins = { publicOrigin: "https://decks.example", siteOrigin: "https://decks.example" }
const secret = "test-user-secret-not-real-0123456789abcdef"
const wednesday = Date.UTC(2026, 10, 11, 12)
const mails: Mail[] = []
const replay = new Replay()
const files = mkdtempSync(path.join(tmpdir(), "aira-self-host-"))
const database = "postgres://test:test@localhost/test"
const readmeStart = readStartSettings(
  selfHostEnvironment({
    SESSION_DATABASE_URL: database,
    DECK_DATABASE_URL: database,
    LISTEN_DATABASE_URL: database,
    FILES_FOLDER: path.join(files, "files"),
    AIRA_ANTHROPIC_KEY: "test-key-not-real",
  }),
)
if ("refusal" in readmeStart) throw new Error(readmeStart.refusal)
const limits = readmeStart.aira.limits
let main = ""
let keyless = ""
let admin = new Client()
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "self-host-session")
  const deck = openPool(info.deck, "self-host-deck")
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin, application_name: "self-host-admin" })
  await admin.connect()
  const shared = {
    ...origins,
    session,
    deck,
    listen,
    now: () => wednesday,
    send: async (mail: Mail) => {
      mails.push(mail)
    },
  }
  const withKey = await serve({
    ...shared,
    aira: { on: true, key: "test-key-not-real", secret, limits, transport: replay.transport, log: () => undefined },
  })
  const withoutKey = await serve({
    ...shared,
    aira: { on: false, key: undefined, secret: undefined, limits, transport: replay.transport },
  })
  main = withKey.base
  keyless = withoutKey.base
  close = async () => {
    await withKey.close()
    await withoutKey.close()
    await listen.close()
    await admin.end()
    await session.end()
    await deck.end()
  }
})

afterAll(async () => {
  await close()
  rmSync(files, { recursive: true, force: true })
})

async function signIn(): Promise<{ email: string; cookie: string }> {
  const email = `self${randomBytes(6).toString("hex")}@example.com`
  return { email, cookie: await signInByCode(main, mails, email) }
}

const usageOf = (base: string, cookie: string) => ask(base, airaRoutes.usage.method, airaRoutes.usage.path, {}, cookie)

describe("Aira on a self-host with the operator's own key", () => {
  it("applies no weekly cap, shared ceiling or country check of ours when started the README's way", async () => {
    const account = await signIn()
    expect((await usageOf(main, account.cookie)).json).toMatchObject({
      usage: { used: 0, allowed: null },
      available: true,
      off: false,
      countryCheck: false,
    })
    await ask(main, airaRoutes.usage.method, airaRoutes.usage.path, {}, account.cookie)
    await admin.query(
      "insert into session.aira_ledger (email, monday, spent) values ($1, $2, $3) on conflict (email) do update set spent = $3",
      [account.email, new Date(Date.UTC(2026, 10, 9)), allowance * 75],
    )
    replay.play({ name: "turn.sse" })
    const turned = await ask(
      main,
      "POST",
      airaRoutes.turn.path,
      { deck: "selfhostdeck", messages: [{ role: "user", content: "Hi" }] },
      account.cookie,
    )
    expect(turned.status).toBe(200)
    const end = JSON.parse(turned.text.trim().split("\n").at(-1) ?? "{}") as { ok?: boolean; usage?: unknown }
    expect(end).toMatchObject({ ok: true, usage: { allowed: null } })
  })

  it("says Aira is off when the server has no key, and refuses a turn as off", async () => {
    const account = await signIn()
    expect((await usageOf(keyless, account.cookie)).json).toMatchObject({ off: true, available: true })
    const turned = await ask(
      keyless,
      "POST",
      airaRoutes.turn.path,
      { deck: "selfhostdeck", messages: [{ role: "user", content: "Hi" }] },
      account.cookie,
    )
    expect([turned.status, turned.json]).toMatchObject([403, { ok: false, refusal: "off" }])
  })
})
