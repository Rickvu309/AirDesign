import { randomBytes } from "node:crypto"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { newDeckTheme } from "@airdesign/taste"
import { Client as Postgres } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo, serve, signInByCode } from "./testing/harness.js"
import type { PinnedNet } from "./platform/pinned-net.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { LocalOriginalStore } from "./platform/local-original-store.js"
import { FontSource } from "./platform/font-source.js"

function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(64)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const view = new DataView(bytes.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return bytes
}

const gates = new Map<string, { reached: () => void; open: Promise<void> }>()

function gate(path: string) {
  let reached = () => {}
  let open = () => {}
  const waiting = new Promise<void>((resolve) => (reached = resolve))
  gates.set(path, { reached, open: new Promise<void>((resolve) => (open = resolve)) })
  return { waiting, open }
}

const net: PinnedNet = {
  resolve: async () => [{ address: "93.184.216.34", family: 4 }],
  get: async (url) => {
    const held = gates.get(url.pathname)
    if (held !== undefined) {
      held.reached()
      await held.open
    }
    const body = png(100 + url.pathname.length, 100)
    return {
      status: 200,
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
let admin = new Postgres()
let base = ""
let close = async () => {}

beforeAll(async () => {
  const fonts = new FontSource(store)
  for (const font of Object.values(newDeckTheme.fonts)) await fonts.family(font)
  const info = await postgresInfo()
  admin = new Postgres({ connectionString: info.admin })
  await admin.connect()
  const session = openPool(info.session, "failed-script-images-session")
  const pool = openPool(info.deck, "failed-script-images-deck")
  const listen = new DeckListen(info.listen)
  const api = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck: pool,
    listen,
    originals: store,
    fonts,
    imageNet: net,
    send: async (mail) => void mails.push(mail),
  })
  base = api.base
  close = async () => {
    await api.close()
    await listen.close()
    await Promise.all([session.end(), pool.end(), admin.end()])
  }
})

afterAll(async () => {
  await close()
})

async function agentWithDeck() {
  const cookie = await signInByCode(base, mails, `pictures${randomBytes(4).toString("hex")}@example.com`)
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { cookie } } }),
  )
  const run = async (script: string, deck?: string) =>
    (
      await client.callTool({
        name: "airdesign_execute",
        arguments: { script, ...(deck === undefined ? {} : { deck }) },
      })
    ).structuredContent as { ok: boolean; deck: string; slides: string[] }
  const made = await run('createDeck({ name: "Pictures" })')
  const editor = `editor${randomBytes(4).toString("hex")}@example.com`
  await admin.query("insert into deck.deck_share (deck_id, email, role) values ($1, $2, 'can-edit')", [
    made.deck,
    editor,
  ])
  const second = new Client({ name: "airdesign-test", version: "0.0.0" })
  await second.connect(
    new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
      requestInit: { headers: { cookie: await signInByCode(base, mails, editor) } },
    }),
  )
  const runSecond = async (script: string, deck: string) =>
    (await second.callTool({ name: "airdesign_execute", arguments: { script, deck } })).structuredContent as {
      ok: boolean
    }
  return { run, runSecond, made, close: () => Promise.all([client.close(), second.close()]) }
}

const insertPicture = (slide: string, image: string) =>
  `insert(${JSON.stringify({ parent: slide, kind: "picture", fill: { image }, box: { x: 72, y: 72, w: 288, h: 144 } })})`
const heldPictures = async (deck: string) =>
  Number((await admin.query("select count(*) from deck.media where deck = $1", [deck])).rows[0].count)

it("drops the pictures a script fetched when the script then fails, and keeps the ones that landed", async () => {
  const agent = await agentWithDeck()
  const { deck, slides } = agent.made
  try {
    const failed = await agent.run(
      `${insertPicture(slides[0]!, "https://images.example.com/first.png")}\nthrow new Error("stop")`,
      deck,
    )
    expect(failed.ok).toBe(false)
    expect(await heldPictures(deck)).toBe(0)

    const landed = await agent.run(insertPicture(slides[0]!, "https://images.example.com/second.png"), deck)
    expect(landed.ok).toBe(true)
    expect(await heldPictures(deck)).toBe(1)
  } finally {
    await agent.close()
  }
})

it("keeps a picture another call found stored while the call that stored it fails", async () => {
  const agent = await agentWithDeck()
  const { deck, slides } = agent.made
  const shared = "https://images.example.com/shared.png"
  const first = gate("/first-wait.png")
  const second = gate("/second--wait.png")
  try {
    const failing = agent.run(
      `${insertPicture(slides[0]!, shared)}\n${insertPicture(slides[0]!, "https://images.example.com/first-wait.png")}\nthrow new Error("stop")`,
      deck,
    )
    await first.waiting
    const landing = agent.runSecond(
      `${insertPicture(slides[0]!, shared)}\n${insertPicture(slides[0]!, "https://images.example.com/second--wait.png")}`,
      deck,
    )
    await second.waiting
    first.open()
    expect((await failing).ok).toBe(false)
    second.open()
    expect((await landing).ok).toBe(true)
    expect(await heldPictures(deck)).toBe(2)
  } finally {
    await agent.close()
  }
})
