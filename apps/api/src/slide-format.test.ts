import { randomBytes } from "node:crypto"

import { accountRoutes, doomRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"

const origins = { publicOrigin: "https://app.example", siteOrigin: "https://site.example" }
const wide = { w: 1920, h: 1080, product: "deck" }
const standard = { w: 1440, h: 1080, product: "deck" }

describe("an account's slide format", () => {
  const mails: Mail[] = []
  let base = ""
  let deckSql: Sql
  const closers: (() => Promise<void>)[] = []

  beforeAll(async () => {
    const info = await postgresInfo()
    const session = openPool(info.session)
    deckSql = openPool(info.deck)
    const listen = new DeckListen(info.listen)
    const served = await serve({
      ...origins,
      session,
      deck: deckSql,
      listen,
      now: () => 1_000_000,
      send: async (mail) => {
        mails.push(mail)
      },
    })
    base = served.base
    closers.push(
      () => served.close(),
      () => listen.close(),
      () => session.end(),
      () => deckSql.end(),
    )
  })

  afterAll(async () => {
    for (const close of closers) await close()
  })

  const signIn = (mark: string) => signInByCode(base, mails, `${mark}-${randomBytes(4).toString("hex")}@example.com`)
  const profile = async (cookie: string) => (await ask(base, "POST", accountRoutes.profile.path, {}, cookie)).json
  const pick = (cookie: string | undefined, format: unknown) =>
    ask(base, "POST", accountRoutes.format.path, { format }, cookie)

  async function sizeOf(cookie: string, deck: string) {
    const opened = doomRoutes.open.result((await ask(base, "POST", doomRoutes.open.path, { deck }, cookie)).json)
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return doom.deckOf(opened.fold).size
  }

  async function created(cookie: string) {
    const deck = `d${randomBytes(8).toString("hex")}`
    expect((await ask(base, "POST", doomRoutes.create.path, { deck }, cookie)).json).toMatchObject({ ok: true })
    return sizeOf(cookie, deck)
  }

  async function agentMade(cookie: string, script: string) {
    const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
      requestInit: { headers: { cookie } },
    })
    const client = new Client({ name: "airdesign-test", version: "0.0.0" })
    await client.connect(transport)
    try {
      const result = await client.callTool({ name: "airdesign_execute", arguments: { script } })
      const answer = result.structuredContent as { ok: boolean; deck: string }
      expect(answer.ok, JSON.stringify(result.content)).toBe(true)
      return await sizeOf(cookie, answer.deck)
    } finally {
      await client.close()
    }
  }

  it("is wide until the person picks standard, and keeps their pick", async () => {
    const cookie = await signIn("format")
    expect(await profile(cookie)).toMatchObject({ ok: true, account: { format: "wide" } })
    expect(await pick(cookie, "standard")).toMatchObject({ status: 200, json: { ok: true, format: "standard" } })
    expect(await profile(cookie)).toMatchObject({ account: { format: "standard" } })
    expect(await pick(cookie, "wide")).toMatchObject({ status: 200 })
    expect(await profile(cookie)).toMatchObject({ account: { format: "wide" } })
  })

  it("refuses an unknown format and a visitor who is not signed in", async () => {
    const cookie = await signIn("refused")
    expect((await pick(cookie, "4:3")).status).toBe(400)
    expect((await pick(undefined, "standard")).status).toBe(401)
    expect(await profile(cookie)).toMatchObject({ account: { format: "wide" } })
  })

  it("makes every new deck of an account in its picked format, and leaves its older decks as they are", async () => {
    const cookie = await signIn("decks")
    const before = `d${randomBytes(8).toString("hex")}`
    await ask(base, "POST", doomRoutes.create.path, { deck: before }, cookie)
    await pick(cookie, "standard")
    expect(await created(cookie)).toEqual(standard)
    expect(await agentMade(cookie, "createDeck()")).toEqual(standard)
    expect(await sizeOf(cookie, before)).toEqual(wide)
  })

  it("lets an agent make one deck in a format other than the account's", async () => {
    const cookie = await signIn("agent")
    expect(await agentMade(cookie, 'createDeck({ format: "standard" })')).toEqual(standard)
    expect(await created(cookie)).toEqual(wide)
    await pick(cookie, "standard")
    expect(await agentMade(cookie, 'createDeck({ format: "wide" })')).toEqual(wide)
  })

  it("forgets the pick with the account", async () => {
    const email = `gone-${randomBytes(4).toString("hex")}@example.com`
    const cookie = await signInByCode(base, mails, email)
    await pick(cookie, "standard")
    expect((await ask(base, "POST", accountRoutes.delete.path, { email }, cookie)).status).toBe(200)
    expect((await deckSql.query("select 1 from deck.account_format where owner = $1", [email])).rows).toEqual([])
  })
})
