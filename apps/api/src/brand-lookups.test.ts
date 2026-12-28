import { randomBytes } from "node:crypto"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { pictureSearch } from "./picture-search/picture-search.js"
import type { PinnedNet, Resolved } from "./platform/pinned-net.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { LocalOriginalStore } from "./platform/local-original-store.js"
import { connected } from "./testing/filled-account.js"

const run = randomBytes(4).toString("hex")
const asked: string[] = []
const net: PinnedNet = {
  resolve: async (): Promise<readonly Resolved[]> => [{ address: "93.184.216.34", family: 4 }],
  get: async (url) => {
    asked.push(url.href)
    return {
      status: 404,
      location: undefined,
      length: 0,
      body: (async function* () {
        yield new Uint8Array()
      })(),
      cancel: () => {},
    }
  },
}
const picture = { type: "image/png", data: "cGljdHVyZQ==" } as const
const mails: Mail[] = []
let base = ""
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "brand-lookups-session")
  const deck = openPool(info.deck, "brand-lookups-deck")
  const listen = new DeckListen(info.listen)
  const api = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    originals: new LocalOriginalStore(),
    imageNet: net,
    logoNet: net,
    pictures: {
      ...pictureSearch({}),
      lead: async (page) => (page === "https://kettle.example.com/" ? picture : undefined),
    },
    accountLimits: { logoLookups: 2, decks: Number.POSITIVE_INFINITY, stored: Number.POSITIVE_INFINITY },
    send: async (mail) => void mails.push(mail),
  })
  base = api.base
  close = async () => {
    await api.close()
    await listen.close()
    await session.end()
    await deck.end()
  }
})

async function outside(cookie: string) {
  return {
    authorization: `Bearer ${(await connected({ base, mails, store: new LocalOriginalStore() }, cookie)).access}`,
  }
}

afterAll(async () => {
  await close()
})

const pagesOf = (domain: string) => asked.filter((href) => href === `https://${domain}/`).length
const fresh = (at: number) => `new${String(at)}-${run}.example.com`

it("refuses a person's and an agent's new brand lookups past the hourly count, and still answers found ones", async () => {
  const cookie = await signInByCode(base, mails, `lookups${randomBytes(4).toString("hex")}@example.com`)
  const find = async (query: string) => (await ask(base, "POST", "/logos/find", { query }, cookie)).json
  expect(await find(fresh(1))).toEqual({ ok: false, refusal: "none" })
  expect(await find(fresh(2))).toEqual({ ok: false, refusal: "none" })
  expect(await find(fresh(3))).toEqual({ ok: false, refusal: "limit" })
  expect(pagesOf(fresh(3))).toBe(0)
  expect(await find(fresh(1))).toEqual({ ok: false, refusal: "none" })
  expect(await find("stripe.com")).toMatchObject({ ok: true })
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: await outside(cookie) } }),
  )
  const call = async (script: string, deck?: string) =>
    (await client.callTool({ name: "airdesign_execute", arguments: { script, ...(deck ? { deck } : {}) } }))
      .structuredContent as { readonly deck: string; readonly slides: readonly string[]; readonly note?: string }
  const made = await call('createDeck({ name: "Logos" })')
  const image = `brand:${fresh(4)}`
  const placed = await call(
    `insert(${JSON.stringify({ parent: made.slides[0], kind: "picture", fill: { image }, box: { x: 72, y: 72, w: 288, h: 144 } })})`,
    made.deck,
  )
  expect(placed.note).toContain("looked up as many new brands")
  expect(pagesOf(fresh(4))).toBe(0)
})

it("reads a site for its picture within the same hourly count, and only at an address", async () => {
  const cookie = await signInByCode(base, mails, `sites${randomBytes(4).toString("hex")}@example.com`)
  const site = async (body: object) => (await ask(base, "POST", "/logos/site", body, cookie)).json
  expect(await site({ page: "" })).toEqual({ ok: false, refusal: "field" })
  expect(await site({ page: "https://kettle.example.com/" })).toEqual({ ok: true, picture })
  expect(await site({ page: "https://cup.example.com/" })).toEqual({ ok: false, refusal: "none" })
  expect(await site({ page: "https://kettle.example.com/" })).toEqual({ ok: false, refusal: "limit" })
})
