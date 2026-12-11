import { randomBytes } from "node:crypto"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode, png } from "./testing/harness.js"
import type { PinnedNet, Resolved } from "./platform/pinned-net.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { LocalOriginalStore } from "./platform/local-original-store.js"
import { connected } from "./testing/filled-account.js"
import { fontShelf, shelfFolder } from "../../../tooling/pdf/font-shelf.mjs"
import { FontSource } from "./platform/font-source.js"

const site = (links: string) => new TextEncoder().encode(`<!doctype html><html><head>${links}</head></html>`)
const run = randomBytes(4).toString("hex")
const sharp = `sharp-${run}.example.com`
const blurry = `blurry-${run}.example.com`
const empty = `empty-${run}.example.com`
const slow = `slow-${run}.example.com`
const served: Record<string, Uint8Array> = {
  [`https://${sharp}/`]: site(
    `<link rel="icon" sizes="16x16" href="/favicon-16.png"><link rel="apple-touch-icon" href="/touch.png">`,
  ),
  [`https://${sharp}/touch.png`]: png(180, 180),
  [`https://${sharp}/favicon-16.png`]: png(16, 16),
  [`https://${blurry}/`]: site(`<link rel="icon" href="/favicon-32.png">`),
  [`https://${blurry}/favicon-32.png`]: png(32, 32),
}
const asked: string[] = []

const net: PinnedNet = {
  resolve: async (): Promise<readonly Resolved[]> => [{ address: "93.184.216.34", family: 4 }],
  get: async (url, _at, signal) => {
    asked.push(url.href)
    if (url.hostname === slow)
      await new Promise((_, refuse) => signal.addEventListener("abort", () => refuse(signal.reason), { once: true }))
    const body = served[url.href] ?? new Uint8Array()
    return {
      status: body.byteLength > 0 ? 200 : 404,
      location: undefined,
      length: body.byteLength,
      body: (async function* () {
        yield body
      })(),
      cancel: () => {},
    }
  },
}

const mails: Mail[] = []
const store = new LocalOriginalStore()
const fonts = new FontSource(fontShelf(shelfFolder))
let base = ""
let deckPool: ReturnType<typeof openPool> | undefined
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "brand-logo-session")
  const deck = openPool(info.deck, "brand-logo-deck")
  deckPool = deck
  const listen = new DeckListen(info.listen)
  const api = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    originals: store,
    fonts,
    imageNet: net,
    logoNet: net,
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
  return { authorization: `Bearer ${(await connected({ base, mails, store: store }, cookie)).access}` }
}

afterAll(async () => {
  await close()
})

type Made = { readonly deck: string; readonly slides: readonly string[] }
type Told = { readonly ok: boolean; readonly note?: string }

async function agent() {
  const cookie = await signInByCode(base, mails, `logo${randomBytes(4).toString("hex")}@example.com`)
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: await outside(cookie) } }),
  )
  const call = async (script: string, deck?: string) =>
    (await client.callTool({ name: "airdesign_execute", arguments: { script, ...(deck ? { deck } : {}) } }))
      .structuredContent as Made & Told & { readonly result?: { readonly layers: string } }
  const place = async (image: string) => {
    const made = await call('createDeck({ name: "Logos" })')
    const placed = await call(
      `insert(${JSON.stringify({ parent: made.slides[0], kind: "picture", fill: { image }, box: { x: 72, y: 72, w: 288, h: 144 } })})`,
      made.deck,
    )
    return { made, placed, read: async () => (await call("get()", made.deck)).result?.layers ?? "" }
  }
  return { cookie, place, call }
}

const pagesOf = (domain: string) => asked.filter((href) => href === `https://${domain}/`).length

it("finds a bundled brand logo for a person with no upstream call", async () => {
  const { cookie } = await agent()
  const before = asked.length
  const found = await ask(base, "POST", "/logos/find", { query: "stripe.com" }, cookie)
  expect(found.json).toMatchObject({ ok: true })
  expect((found.json as { logos: readonly unknown[] }).logos[0]).toMatchObject({
    name: "Stripe",
    type: "image/svg+xml",
  })
  expect(asked.length).toBe(before)
})

it("places a brand logo for an agent in one call, and a second deck reuses the first lookup", async () => {
  const first = await agent()
  const a = await first.place(`brand:${sharp}`)
  expect(a.placed.ok).toBe(true)
  expect(await a.read()).toMatch(/image:[0-9a-f]{64}/)
  const second = await agent()
  const b = await second.place(`brand:${sharp}`)
  expect(b.placed.ok).toBe(true)
  expect(pagesOf(sharp)).toBe(1)
  expect(asked.filter((href) => href.endsWith("/favicon-16.png"))).toEqual([])
})

it("refuses a site that only has blurry icons, says why, and remembers the miss", async () => {
  const { place } = await agent()
  const once = await place(`brand:${blurry}`)
  expect(once.placed).toMatchObject({ ok: false })
  expect(once.placed.note).toContain("under 64 px")
  const again = await place(`brand:${blurry}`)
  expect(again.placed.note).toContain("under 64 px")
  expect(pagesOf(blurry)).toBe(1)
  const none = await place(`brand:${empty}`)
  expect(none.placed.note).toContain("no logo was found")
  await place(`brand:${empty}`)
  expect(pagesOf(empty)).toBe(1)
})

it("does not remember a miss for a site that could not answer in time, so the next lookup asks again", async () => {
  const { place } = await agent()
  const once = await place(`brand:${slow}`)
  expect(once.placed).toMatchObject({ ok: false })
  await place(`brand:${slow}`)
  expect(pagesOf(slow)).toBe(2)
}, 30_000)

it("reuses one stored logo on three slides: one deck.media row and no second fetch", async () => {
  const { call } = await agent()
  const reused = `reused-${run}.example.com`
  const made = await call('createDeck({ name: "Reuse" })')
  const before = asked.length
  const slides = [made.slides[0]!]
  for (let at = 1; at < 3; at += 1) {
    const added = await call('insert({ kind: "slide" })', made.deck)
    slides.push((added as unknown as { result: string }).result)
  }
  const files = { [`https://${reused}/`]: site(`<link rel="apple-touch-icon" href="/touch.png">`) }
  Object.assign(served, files, { [`https://${reused}/touch.png`]: png(180, 180) })
  for (const slide of slides) {
    const placed = await call(
      `insert(${JSON.stringify({ parent: slide, kind: "picture", fill: { image: `brand:${reused}` } })})`,
      made.deck,
    )
    expect(placed.ok, JSON.stringify(placed)).toBe(true)
  }
  const rows = await deckPool!.query<{ count: string }>("select count(*) from deck.media where deck = $1", [made.deck])
  expect(Number(rows.rows[0]!.count)).toBe(1)
  expect(asked.slice(before).filter((href) => href.includes(reused))).toEqual([
    `https://${reused}/`,
    `https://${reused}/touch.png`,
  ])
  const read = await call("get().pictures", made.deck)
  expect((read as unknown as { result: unknown }).result).toEqual([
    { image: expect.stringMatching(/^[0-9a-f]{64}$/), name: reused },
  ])
})
