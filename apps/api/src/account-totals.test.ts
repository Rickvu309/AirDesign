import { randomBytes } from "node:crypto"

import { deckRoutes, doomRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { LocalOriginalStore } from "./platform/local-original-store.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const mails: Mail[] = []
let clock = Date.UTC(2026, 11, 10, 6)
const bases = { roomy: "", tight: "" }
let close = async () => {}

const person: doom.Author = { kind: "person", id: "tab-1" }
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "account-totals-session")
  const deck = openPool(info.deck, "account-totals-deck")
  const listen = new DeckListen(info.listen)
  const shared = {
    session,
    deck,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    originals: new LocalOriginalStore(),
    now: () => clock,
    send: async (mail: Mail) => void mails.push(mail),
  }
  const roomy = await serve(shared)
  const tight = await serve({ ...shared, accountLimits: { logoLookups: 120, decks: 3, stored: 60_000 } })
  bases.roomy = roomy.base
  bases.tight = tight.base
  close = async () => {
    await roomy.close()
    await tight.close()
    await listen.close()
    await Promise.all([session.end(), deck.end()])
  }
})

afterAll(async () => {
  await close()
})

async function signedIn(base: string) {
  const email = `totals${randomBytes(5).toString("hex")}@example.com`
  const cookie = await signInByCode(base, mails, email)
  const post = async (path: string, body: unknown) => (await ask(base, "POST", path, body, cookie)).json as any
  const create = (deck = `totals${randomBytes(6).toString("hex")}`) =>
    post(doomRoutes.create.path, { deck }).then((answer) => ({ deck, answer }))
  let made = 0
  const write = (deck: string, once: string, words: string) => {
    made += 1
    const node = doom.nodeId(`p:${String(made)}`)
    return post(doomRoutes.edit.path, {
      deck,
      edit: {
        once,
        author: person,
        writes: [
          { node, prop: "type", value: "shape" },
          { node, prop: "parent", value: at(startIds.slide) },
          { node, prop: "name", value: words },
        ],
      },
    })
  }
  const mcp = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await mcp.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { cookie } } }))
  const execute = async (script: string) =>
    (await mcp.callTool({ name: "airdesign_execute", arguments: { script } })).structuredContent as Record<
      string,
      unknown
    >
  return { email, post, create, write, execute }
}

describe("an account at its deck total", () => {
  it("is refused a new deck by the editor and by its agent, and keeps opening, editing and deleting its decks", async () => {
    const someone = await signedIn(bases.tight)
    const decks = [await someone.create(), await someone.create(), await someone.create()].map(({ deck }) => deck)
    expect((await someone.create()).answer).toMatchObject({ ok: false, refusal: "limit" })
    expect(await someone.execute("createDeck()")).toMatchObject({ ok: false, refusal: "full" })
    expect((await someone.post(doomRoutes.open.path, { deck: decks[0] })).ok).toBe(true)
    expect((await someone.write(decks[0]!, "kept", "Still editable")).ok).toBe(true)
    await someone.post(deckRoutes.trash.path, { deck: decks[0] })
    expect((await someone.create()).answer).toMatchObject({ ok: false, refusal: "limit" })
    await someone.post(deckRoutes.delete.path, { decks: [decks[0]] })
    expect((await someone.create()).answer.ok).toBe(true)
    clock += 61_000
  })
})

describe("an account at its stored total", () => {
  it("refuses edits and pictures past the total, says the account is full, and makes room when a deck is deleted", async () => {
    const someone = await signedIn(bases.tight)
    const { deck } = await someone.create()
    const words = "x".repeat(150)
    let landed = 0
    let last: any
    for (; landed < 1_000; landed += 1) {
      last = await someone.write(deck, `w${String(landed)}`, words)
      if (last.ok !== true) break
    }
    expect(landed).toBeGreaterThan(50)
    expect(last).toMatchObject({ ok: false, refusal: "edit", refused: "limit", field: "account" })
    expect((await someone.post(doomRoutes.open.path, { deck })).ok).toBe(true)
    expect(await someone.post(deckRoutes.mediaUpload.path, { deck, bytes: 10, sha256: "c".repeat(64) })).toMatchObject({
      ok: false,
      refusal: "limit",
    })
    expect((await someone.create()).answer).toMatchObject({ ok: false, refusal: "limit" })
    await someone.post(deckRoutes.trash.path, { deck })
    await someone.post(deckRoutes.delete.path, { decks: [deck] })
    const next = await someone.create()
    expect(next.answer.ok).toBe(true)
    expect((await someone.write(next.deck, "after", words)).ok).toBe(true)
    clock += 61_000
  })

  it("leaves an account with no total untouched by the same edits", async () => {
    const someone = await signedIn(bases.roomy)
    const { deck } = await someone.create()
    for (let landed = 0; landed < 120; landed += 1)
      expect((await someone.write(deck, `w${String(landed)}`, "x".repeat(150))).ok).toBe(true)
    clock += 61_000
  })
})
