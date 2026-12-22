import { createHash, randomBytes } from "node:crypto"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { activeParts } from "@airdesign/doom/testing"
import { Client as Admin } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { postgresInfo, serve, signInByCode, png } from "./testing/harness.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"
import { LocalOriginalStore } from "./platform/local-original-store.js"
import { fontShelf, shelfFolder } from "../../../tooling/pdf/font-shelf.mjs"
import { FontSource } from "./platform/font-source.js"

const origins = { publicOrigin: "https://app.example", siteOrigin: "https://site.example" }

type Made = { readonly deck: string; readonly slides: readonly string[] }
type Said = {
  readonly ok: boolean
  readonly result?: unknown
  readonly note: string
  readonly runId?: string
}
type Read = { readonly pictures: readonly { readonly image: string }[]; readonly layers: string }

const bars = Array.from(
  { length: 60 },
  (_, at) =>
    `<rect x="${String(at * 2)}" y="${String(60 - (at % 30))}" width="1.5" height="${String(at % 30)}" fill="steelblue"/>`,
).join("")
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60" viewBox="0 0 120 60">${bars}<circle cx="30" cy="30" r="20" fill="orange" onclick="alert(1)"/><text x="4" y="12">Q3 #1</text></svg>`

const photo = (width: number, height: number) => {
  const bytes = new Uint8Array(3_000)
  bytes.set(png(width, height))
  return bytes
}

const base64 = (bytes: Uint8Array) => `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`
const box = { x: 72, y: 72, w: 288, h: 144 }

describe("an agent places pictures from its own bytes as data images", () => {
  const mails: Mail[] = []
  const store = new LocalOriginalStore()
  const fonts = new FontSource(fontShelf(shelfFolder))
  let base = ""
  let pool: Sql = openPool("postgres://deck@127.0.0.1/api")
  let admin = new Admin()
  let close = async () => {}

  beforeAll(async () => {
    const info = await postgresInfo()
    const session = openPool(info.session, "data-image-session")
    pool = openPool(info.deck, "data-image-deck")
    admin = new Admin({ connectionString: info.admin, application_name: "data-image-admin" })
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
    const cookie = await signInByCode(base, mails, `data${randomBytes(4).toString("hex")}@example.com`)
    const client = new Client({ name: "airdesign-test", version: "0.0.0" })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { cookie } } }),
    )
    const created = await client.callTool({
      name: "airdesign_execute",
      arguments: { script: 'createDeck({ name: "Pictures" })' },
    })
    return { client, made: created.structuredContent as Made }
  }

  async function execute(client: Client, deck: string, script: string): Promise<Said> {
    const answer = await client.callTool({ name: "airdesign_execute", arguments: { deck, script } })
    return answer.structuredContent as Said
  }

  const read = async (client: Client, deck: string) => (await execute(client, deck, "get()")).result as Read

  const insert = (made: Made, image: string) =>
    `insert(${JSON.stringify({ parent: made.slides[0], kind: "picture", fill: { image }, box })})`

  const heldRows = async (deck: string) =>
    (await admin.query<{ key: string; sha256: string }>("select key, sha256 from deck.media where deck = $1", [deck]))
      .rows

  const sha256Of = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")

  it("stores a PNG and an SVG it sends as data images, lists both hashes, and paints them", async () => {
    const { client, made } = await opened()
    try {
      const raster = photo(400, 100)
      const answer = await execute(
        client,
        made.deck,
        `${insert(made, base64(raster))}\n${insert(made, `data:image/svg+xml,${svg}`)}`,
      )
      expect(answer.ok, answer.note).toBe(true)
      const rows = await heldRows(made.deck)
      expect(rows.map((row) => row.sha256)).toContain(sha256Of(raster))
      expect(rows).toHaveLength(2)
      const vector = rows.find((row) => row.sha256 !== sha256Of(raster))!
      expect(activeParts((await store.read(vector.key))!)).toEqual([])
      const deck = await read(client, made.deck)
      expect(deck.pictures.map((picture) => picture.image).sort()).toEqual(rows.map((row) => row.sha256).sort())
      for (const row of rows) expect(deck.layers).toContain(`image:${row.sha256}`)
      expect(deck.layers).not.toContain("data:")
    } finally {
      await client.close()
    }
  }, 20_000)

  it("changes a picture's fill to a data image with update", async () => {
    const { client, made } = await opened()
    try {
      const added = await execute(client, made.deck, insert(made, base64(png(40, 40))))
      expect(added.ok, added.note).toBe(true)
      const next = png(300, 200)
      const updated = await execute(
        client,
        made.deck,
        `update(${JSON.stringify({ target: added.result, fill: { image: base64(next) } })})`,
      )
      expect(updated.ok, updated.note).toBe(true)
      expect((await read(client, made.deck)).layers).toContain(`image:${sha256Of(next)}`)
    } finally {
      await client.close()
    }
  })

  it("refuses eleven data images in one call, and stores none of them", async () => {
    const { client, made } = await opened()
    try {
      const script = Array.from({ length: 11 }, (_, at) => insert(made, base64(png(40 + at, 40)))).join("\n")
      const answer = await execute(client, made.deck, script)
      expect(answer.ok).toBe(false)
      expect(answer.note).toContain("One call fetches at most 10 images")
      expect(await heldRows(made.deck)).toEqual([])
    } finally {
      await client.close()
    }
  })

  it("points a script too long for its picture at uploadLink()", async () => {
    const { client, made } = await opened()
    try {
      const answer = await execute(client, made.deck, insert(made, base64(randomBytes(80_000))))
      expect(answer.ok).toBe(false)
      expect(answer.note).toContain("A picture too big for that goes through uploadLink().")
      expect(await heldRows(made.deck)).toEqual([])
    } finally {
      await client.close()
    }
  })

  it("names a refused data image by its header alone, and stores nothing", async () => {
    const { client, made } = await opened()
    try {
      const image = base64(new TextEncoder().encode("not a picture, only words that go on and on"))
      const answer = await execute(client, made.deck, insert(made, image))
      expect(answer.ok).toBe(false)
      expect(answer.note).toContain('"data:image/png;base64,…" was not used because the file is not a PNG')
      expect(JSON.stringify(answer)).not.toContain(image)
      expect(await heldRows(made.deck)).toEqual([])
    } finally {
      await client.close()
    }
  })

  it("takes the pictures off the deck when the run that placed them is undone", async () => {
    const { client, made } = await opened()
    try {
      const answer = await execute(client, made.deck, insert(made, base64(photo(400, 100))))
      expect(answer.ok, answer.note).toBe(true)
      expect((await read(client, made.deck)).pictures).toHaveLength(1)
      const undone = await client.callTool({
        name: "airdesign_undo_run",
        arguments: { deck: made.deck, runId: answer.runId },
      })
      expect(undone.structuredContent).toMatchObject({ ok: true })
      const after = await read(client, made.deck)
      expect(after.pictures).toEqual([])
      expect(after.layers).not.toContain("image:")
    } finally {
      await client.close()
    }
  })
})
