import { randomBytes } from "node:crypto"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { newDeckTheme } from "@airdesign/taste"
import { Client as Admin } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { postgresInfo, serve, signInByCode, png } from "./testing/harness.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"
import { LocalOriginalStore } from "./platform/local-original-store.js"
import { FontSource } from "./platform/font-source.js"

const origins = { publicOrigin: "https://app.example", siteOrigin: "https://site.example" }

type Made = { readonly deck: string; readonly slides: readonly string[] }
type Link = { readonly url: string; readonly expires: string; readonly how: string }
type Uploaded = {
  readonly ok: boolean
  readonly image?: string
  readonly width?: number
  readonly height?: number
  readonly refusal?: string
  readonly note: string
}

describe("an agent uploads an image file to a deck through a link execute gives it", () => {
  const mails: Mail[] = []
  const store = new LocalOriginalStore()
  const fonts = new FontSource(store)
  let base = ""
  let pool: Sql = openPool("postgres://deck@127.0.0.1/api")
  let admin = new Admin()
  let close = async () => {}

  beforeAll(async () => {
    for (const font of Object.values(newDeckTheme.fonts)) await fonts.family(font)
    const info = await postgresInfo()
    const session = openPool(info.session, "image-upload-session")
    pool = openPool(info.deck, "image-upload-deck")
    admin = new Admin({ connectionString: info.admin, application_name: "image-upload-admin" })
    await admin.connect()
    const listen = new DeckListen(info.listen)
    const api = await serve({
      ...origins,
      session,
      deck: pool,
      listen,
      originals: store,
      fonts,
      send: async (mail) => void mails.push(mail),
    })
    base = api.base
    close = async () => {
      await api.close()
      await listen.close()
      await admin.end()
      await session.end()
      await pool.end()
    }
  })

  afterAll(async () => {
    await close()
  })

  async function opened(): Promise<{ client: Client; made: Made }> {
    const cookie = await signInByCode(base, mails, `upload${randomBytes(4).toString("hex")}@example.com`)
    const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
      requestInit: { headers: { cookie } },
    })
    const client = new Client({ name: "airdesign-test", version: "0.0.0" })
    await client.connect(transport)
    const created = await client.callTool({
      name: "airdesign_execute",
      arguments: { script: 'createDeck({ name: "Photos" })' },
    })
    return { client, made: created.structuredContent as Made }
  }

  async function execute(client: Client, deck: string, script: string) {
    const answer = await client.callTool({ name: "airdesign_execute", arguments: { deck, script } })
    return answer.structuredContent as { readonly ok: boolean; readonly result?: unknown; readonly note: string }
  }

  async function linkFor(client: Client, deck: string): Promise<Link> {
    const answer = await execute(client, deck, "uploadLink()")
    expect(answer.ok, answer.note).toBe(true)
    return answer.result as Link
  }

  async function post(url: string, bytes: Uint8Array): Promise<{ status: number; body: Uploaded }> {
    const local = new URL(url)
    const response = await fetch(`${base}${local.pathname}${local.search}`, { method: "POST", body: bytes })
    return { status: response.status, body: (await response.json()) as Uploaded }
  }

  it("stores the posted file as deck media, answers its hash, and the hash paints as a picture", async () => {
    const { client, made } = await opened()
    try {
      const link = await linkFor(client, made.deck)
      expect(link.url.startsWith("https://app.example/decks/images/upload?token=")).toBe(true)
      expect(link.how).toContain("curl --data-binary @")
      const uploaded = await post(link.url, png(400, 100))
      expect(uploaded.status, uploaded.body.note).toBe(200)
      expect(uploaded.body).toMatchObject({ ok: true, image: expect.stringMatching(/^[0-9a-f]{64}$/) })
      const image = uploaded.body.image!
      expect(uploaded.body.note).toContain(image)
      const box = { x: 72, y: 72, w: 288, h: 72 }
      const inserted = await execute(
        client,
        made.deck,
        `insert(${JSON.stringify({ parent: made.slides[0], kind: "picture", fill: { image }, box })})`,
      )
      expect(inserted.ok, inserted.note).toBe(true)
      const read = await execute(client, made.deck, "get().layers")
      expect(String(read.result)).toContain(`image:${image}`)
      const again = await post(link.url, png(400, 100))
      expect(again.body.image).toBe(image)
    } finally {
      await client.close()
    }
  })

  it("refuses a file that is not an image, and stores nothing", async () => {
    const { client, made } = await opened()
    try {
      const link = await linkFor(client, made.deck)
      const uploaded = await post(link.url, new TextEncoder().encode("not a picture"))
      expect(uploaded.status).toBe(415)
      expect(uploaded.body).toMatchObject({ ok: false, refusal: "type" })
      const held = await admin.query("select count(*)::int as count from deck.media where deck = $1", [made.deck])
      expect(held.rows[0].count).toBe(0)
    } finally {
      await client.close()
    }
  })

  it("refuses an unknown or expired link, and points the agent at a new one", async () => {
    const { client, made } = await opened()
    try {
      const unknown = await post(`${base}/decks/images/upload?token=nothing`, png(40, 40))
      expect(unknown.status).toBe(404)
      expect(unknown.body.note).toContain("uploadLink")
      const link = await linkFor(client, made.deck)
      await admin.query("update deck.image_upload set expires = now() - interval '1 second' where deck = $1", [
        made.deck,
      ])
      const expired = await post(link.url, png(40, 40))
      expect(expired.status).toBe(404)
      expect(expired.body).toMatchObject({ ok: false, refusal: "link" })
    } finally {
      await client.close()
    }
  })

  it("gives no link for a deck the agent cannot open", async () => {
    const { client } = await opened()
    const other = await opened()
    try {
      const answer = await execute(client, other.made.deck, "uploadLink()")
      expect(answer.ok).toBe(false)
    } finally {
      await client.close()
      await other.client.close()
    }
  })
})
