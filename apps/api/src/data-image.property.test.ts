import { createHash, randomBytes } from "node:crypto"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { doomRoutes, storedPicture } from "@airdesign/catalog"
import { limits, mediaTypeOf } from "@airdesign/doom"
import { activeParts, logoCorpus } from "@airdesign/doom/testing"
import fc from "fast-check"
import { Client as Admin } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode, png } from "./testing/harness.js"
import { startIds } from "./doom/doom-start.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"
import { LocalOriginalStore } from "./platform/local-original-store.js"
import { fontShelf, shelfFolder } from "../../../tooling/pdf/font-shelf.mjs"
import { FontSource } from "./platform/font-source.js"

type Said = { readonly ok: boolean; readonly result?: unknown; readonly note: string }
type Uploaded = { readonly ok: boolean; readonly image?: string; readonly note: string }
type Picture = { readonly bytes: Uint8Array; readonly image: string }
type Outcome = { readonly stored: string } | { readonly refused: string }

const mails: Mail[] = []
const store = new LocalOriginalStore()
let base = ""
let pool: Sql = openPool("postgres://deck@127.0.0.1/api")
let admin = new Admin()
let client = new Client({ name: "airdesign-test", version: "0.0.0" })
let cookie = ""
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "data-image-property-session")
  pool = openPool(info.deck, "data-image-property-deck")
  admin = new Admin({ connectionString: info.admin, application_name: "data-image-property-admin" })
  await admin.connect()
  const listen = new DeckListen(info.listen)
  const api = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck: pool,
    listen,
    originals: store,
    fonts: new FontSource(fontShelf(shelfFolder)),
    send: async (mail) => void mails.push(mail),
  })
  base = api.base
  cookie = await signInByCode(base, mails, `twins${randomBytes(4).toString("hex")}@example.com`)
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { cookie } } }),
  )
  close = async () => {
    await client.close()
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

async function execute(script: string, deck?: string): Promise<Said> {
  const answer = await client.callTool({
    name: "airdesign_execute",
    arguments: { script, ...(deck === undefined ? {} : { deck }) },
  })
  return answer.structuredContent as Said
}

const filler = (deck: string) => `filled/${deck}`

async function filledDeck(room: number | undefined): Promise<string> {
  const deck = `twin${randomBytes(6).toString("hex")}`
  expect((await ask(base, "POST", doomRoutes.create.path, { deck }, cookie)).json).toMatchObject({ ok: true })
  if (room !== undefined)
    await admin.query("insert into deck.media (key, deck, sha256, bytes) values ($1, $2, $3, $4)", [
      filler(deck),
      deck,
      storedPicture(createHash("sha256").update(filler(deck)).digest("hex")),
      limits.bytes - room,
    ])
  return deck
}

const heldRows = async (deck: string) =>
  (
    await admin.query<{ key: string; sha256: string }>(
      "select key, sha256 from deck.media where deck = $1 and key <> $2",
      [deck, filler(deck)],
    )
  ).rows

const after = (note: string, words: string) => {
  const at = note.indexOf(words)
  return at === -1 ? `no reason in: ${note}` : note.slice(at + words.length)
}

async function placed(picture: Picture, room: number | undefined): Promise<Outcome> {
  const deck = await filledDeck(room)
  const script = `insert(${JSON.stringify({ parent: startIds.slide, kind: "picture", fill: { image: picture.image }, box: { x: 72, y: 72, w: 288, h: 144 } })})`
  const answer = await execute(script, deck)
  expect(JSON.stringify(answer)).not.toContain(JSON.stringify(picture.image).slice(1, -1))
  const rows = await heldRows(deck)
  for (const row of rows) {
    const bytes = (await store.read(row.key))!
    if (mediaTypeOf(bytes) === "image/svg+xml") expect(activeParts(bytes)).toEqual([])
  }
  if (!answer.ok) {
    expect(rows).toEqual([])
    return { refused: after(answer.note, " was not used because ") }
  }
  expect(rows).toHaveLength(1)
  return { stored: rows[0]!.sha256 }
}

async function uploaded(picture: Picture, room: number | undefined): Promise<Outcome> {
  const deck = await filledDeck(room)
  const link = (await execute("uploadLink()", deck)).result as { readonly url: string }
  const local = new URL(link.url)
  const response = await fetch(`${base}${local.pathname}${local.search}`, { method: "POST", body: picture.bytes })
  const body = (await response.json()) as Uploaded
  const rows = await heldRows(deck)
  if (!body.ok) {
    expect(rows).toEqual([])
    return { refused: after(body.note, " was not stored because ") }
  }
  expect(rows.map((row) => row.sha256)).toEqual([body.image])
  return { stored: body.image! }
}

const corpus = (await logoCorpus()).filter((file) => file.bytes.byteLength < 20_000)

const gif = (width: number, height: number) => {
  const bytes = new Uint8Array(32)
  bytes.set(new TextEncoder().encode("GIF89a"))
  const view = new DataView(bytes.buffer)
  view.setUint16(6, width, true)
  view.setUint16(8, height, true)
  return bytes
}

const side = fc.integer({ min: 1, max: 3_000 })
const raster = fc.oneof(
  fc.tuple(side, side).map(([width, height]) => png(width, height)),
  fc.tuple(side, side).map(([width, height]) => gif(width, height)),
  fc.constantFrom(...corpus.map((file) => file.bytes)),
  fc.uint8Array({ minLength: 1, maxLength: 1_500 }),
  fc
    .tuple(side, side, fc.integer({ min: 1, max: 23 }))
    .map(([width, height, kept]) => png(width, height).slice(0, kept)),
  fc.integer({ min: 6_400, max: 40_000 }).map((width) => png(width, Math.floor(limits.pixels / width) + 1)),
)

const open = (width: number, height: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}">`
const safe = [
  '<rect width="10" height="10" fill="steelblue"/>',
  '<circle cx="20" cy="20" r="8" fill="tomato"/>',
  '<path d="M0 0 L30 30" stroke="black" stroke-width="2"/>',
  '<text x="2" y="30" font-size="8">Q3 #1 "up" &amp; é</text>',
]
const hostile = [
  "<script>alert(1)</script>",
  '<script xlink:href="https://evil.example/x.js"/>',
  '<rect width="10" height="10" onclick="alert(1)"/>',
  '<circle r="5" onload="steal()"/>',
  '<a href="javascript:alert(1)"><rect width="5" height="5"/></a>',
  '<a xlink:href="javascript:alert(1)"><rect width="5" height="5"/></a>',
  '<use href="https://evil.example/sprite.svg#mark"/>',
  '<use xlink:href="https://evil.example/sprite.svg#mark"/>',
  '<foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml">hi</div></foreignObject>',
  '<image href="https://evil.example/a.png" width="10" height="10"/>',
  '<image xlink:href="https://evil.example/a.png" width="10" height="10"/>',
  "<style>@import url(https://evil.example/a.css);</style>",
  '<rect width="10" height="10" style="fill:url(https://evil.example/p.svg#g)"/>',
  '<animate attributeName="href" to="javascript:alert(1)"/>',
  '<set attributeName="onmouseover" to="alert(1)"/>',
]
const entities = '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaaaaaa"><!ENTITY b "&a;&a;&a;&a;">]>'

const svgText = fc
  .record({
    width: fc.integer({ min: 8, max: 400 }),
    height: fc.integer({ min: 8, max: 400 }),
    parts: fc.oneof(
      fc.array(fc.constantFrom(...safe), { minLength: 1, maxLength: 5 }),
      fc.array(fc.constantFrom(...safe, ...hostile), { minLength: 1, maxLength: 6 }),
    ),
    declared: fc.boolean(),
  })
  .map(
    ({ width, height, parts, declared }) =>
      `${declared ? entities : ""}${open(width, height)}${parts.join("")}${declared ? "<text>&b;</text>" : ""}</svg>`,
  )

const declaredType = fc.constantFrom("image/png", "image/svg+xml", "image/jpeg", "application/octet-stream", "")
const base64Word = fc.constantFrom("base64", "BASE64", "Base64")
const escaped = (bytes: Uint8Array) => [...bytes].map((byte) => `%${byte.toString(16).padStart(2, "0")}`).join("")

const asBase64 = (bytes: Uint8Array) =>
  fc
    .tuple(declaredType, base64Word)
    .map(([type, word]): Picture => ({ bytes, image: `data:${type};${word},${Buffer.from(bytes).toString("base64")}` }))
const asEscapes = (bytes: Uint8Array) =>
  declaredType.map((type): Picture => ({ bytes, image: `data:${type},${escaped(bytes)}` }))

const picture = fc.oneof(
  raster.chain((bytes) => fc.oneof(asBase64(bytes), asEscapes(bytes))),
  svgText.chain((text) => {
    const bytes = new TextEncoder().encode(text)
    return fc.oneof(
      fc.constant<Picture>({ bytes, image: `data:image/svg+xml,${text}` }),
      fc.constant<Picture>({ bytes, image: `data:image/svg+xml;charset=utf-8,${text}` }),
      asBase64(bytes),
    )
  }),
)

const room = fc.oneof(fc.constant(undefined), fc.integer({ min: 0, max: 400 }), fc.integer({ min: 0, max: 6_000 }))

it("stores the bytes an agent sends as a data image exactly as an upload of those bytes, or refuses both for the same reason", async () => {
  await fc.assert(
    fc.asyncProperty(picture, room, async (sent, free) => {
      const asData = await placed(sent, free)
      const asUpload = await uploaded(sent, free)
      expect(asData).toEqual(asUpload)
    }),
    { numRuns: 20 },
  )
}, 180_000)
