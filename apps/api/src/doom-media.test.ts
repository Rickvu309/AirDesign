import { createHash, randomBytes } from "node:crypto"
import { deflateSync } from "node:zlib"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"
import { accountRoutes } from "@airdesign/catalog"
import { embeddedPngLimits, limits } from "@airdesign/doom"
import { embeddedPngArt } from "@airdesign/doom/testing"

import { ask, signInByCode, postgresInfo, serve } from "./testing/harness.js"
import { DeckListen, openPool, type Mail, type OriginalUpload } from "./index.js"
import { LocalOriginalStore } from "./platform/local-original-store.js"
import { drainOriginals } from "./doom/original.js"

const bytes = Buffer.from("added picture bytes")
const sha256 = createHash("sha256").update(bytes).digest("hex")
const store = new LocalOriginalStore()
const mails: Mail[] = []
let base = ""
let bare = ""
let cookie = ""
let admin = new Client()
let sequence = 0
let close = async () => {}

it("removes an account's picture rows and its device key when the person deletes the account", async () => {
  const email = "media-device-leaving@example.com"
  const leaving = await signInByCode(base, mails, email)
  const id = `media-device-leaving${String(++sequence)}`
  await post("/doom/create", { deck: id }, leaving)
  await post("/decks/media/upload", { deck: id, bytes: bytes.length, sha256 }, leaving)
  const device = await admin.query<{ device: string }>("select device from session.account where email = $1", [email])
  const key = device.rows[0]?.device ?? ""
  expect(key).toMatch(/^[0-9a-f]{32}$/)
  const [media] = await keys(id)
  const deleted = await post(accountRoutes.delete.path, { email }, leaving)
  expect(deleted.json).toEqual({ ok: true })
  expect(await keys(id)).toEqual([])
  expect((await admin.query("select key from deck.original_delete where key = $1", [media])).rows).toEqual([
    { key: media },
  ])
  expect((await admin.query("select email from session.account where device = $1", [key])).rows).toEqual([])
})

async function post(path: string, body: unknown, session = cookie, origin = base) {
  return ask(origin, "POST", path, body, session)
}

async function deck(): Promise<string> {
  const id = `media${String(++sequence)}`
  expect((await post("/doom/create", { deck: id })).json).toMatchObject({ ok: true })
  return id
}

async function upload(id: string, size = bytes.length, digest = sha256): Promise<OriginalUpload> {
  const reply = await post("/decks/media/upload", { deck: id, bytes: size, sha256: digest })
  expect(reply.json).toMatchObject({ ok: true })
  return reply.json as OriginalUpload
}

async function keys(id: string): Promise<string[]> {
  const result = await admin.query<{ key: string }>("select key from deck.media where deck = $1", [id])
  return result.rows.map((row) => row.key)
}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session)
  const db = openPool(info.deck)
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const options = {
    session,
    deck: db,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail: Mail) => {
      mails.push(mail)
    },
  }
  const served = await serve({ ...options, originals: store })
  const unconfigured = await serve(options)
  base = served.base
  bare = unconfigured.base
  cookie = await signInByCode(base, mails, "media@example.com")
  close = async () => {
    await served.close()
    await unconfigured.close()
    await listen.close()
    await session.end()
    await db.end()
    await admin.end()
  }
})

afterAll(async () => {
  await close()
})

it("stores an added picture's bytes by hash and hands them to a second session once they land", async () => {
  const id = await deck()
  expect((await post("/decks/media", { deck: id, sha256 })).json).toEqual({ ok: false, refusal: "missing" })
  const signed = await upload(id)
  expect((await post("/decks/media", { deck: id, sha256 })).json).toEqual({ ok: false, refusal: "missing" })
  store.put(signed.url, bytes, signed.headers)
  const second = await signInByCode(base, mails, "media@example.com")
  const reply = await post("/decks/media", { deck: id, sha256 }, second)
  expect(reply.json).toMatchObject({ ok: true, bytes: bytes.length, sha256 })
  expect(Buffer.from(store.get((reply.json as { url: string }).url))).toEqual(bytes)
})

it("signs the same key again for the same bytes so a failed upload retries", async () => {
  const id = await deck()
  await upload(id)
  await upload(id)
  expect(await keys(id)).toHaveLength(1)
  expect((await post("/decks/media/upload", { deck: id, bytes: bytes.length + 1, sha256 })).json).toEqual({
    ok: false,
    refusal: "present",
  })
})

it("refuses a picture over the media limit and pictures that would take the deck over its size limit", async () => {
  const id = await deck()
  expect((await post("/decks/media/upload", { deck: id, bytes: limits.media, sha256 })).json).toEqual({
    ok: false,
    refusal: "limit",
  })
  const many = Math.ceil(limits.bytes / (limits.media - 1))
  for (let index = 0; index < many - 1; index += 1) {
    await upload(id, limits.media - 1, createHash("sha256").update(String(index)).digest("hex"))
  }
  const last = createHash("sha256").update("last").digest("hex")
  expect((await post("/decks/media/upload", { deck: id, bytes: limits.media - 1, sha256: last })).json).toEqual({
    ok: false,
    refusal: "limit",
  })
})

it("answers owner to another account and a session to nobody", async () => {
  const id = await deck()
  await upload(id)
  const other = await signInByCode(base, mails, "other-media@example.com")
  for (const [route, body] of [
    ["/decks/media", { deck: id, sha256 }],
    ["/decks/media/upload", { deck: id, bytes: bytes.length, sha256 }],
  ] as const) {
    expect((await post(route, body, other)).json).toEqual({ ok: false, refusal: "owner" })
    expect((await ask(base, "POST", route, body)).status).toBe(401)
    expect((await post(route, body, cookie, bare)).json).toEqual({ ok: false, refusal: "storage" })
  }
  expect((await post("/decks/media", { deck: id, sha256: "x" })).json).toEqual({ ok: false, refusal: "field" })
})

it("queues an added picture's object for removal when its deck is deleted for good", async () => {
  const id = await deck()
  const signed = await upload(id)
  store.put(signed.url, bytes, signed.headers)
  const [key] = await keys(id)
  await post("/decks/trash", { deck: id })
  expect((await post("/decks/delete", { decks: [id] })).json).toEqual({ ok: true, deleted: [id] })
  expect(await keys(id)).toEqual([])
  expect((await admin.query("select key from deck.original_delete where key = $1", [key])).rows).toEqual([{ key }])
  await admin.query("update deck.original_delete set expires = now() - interval '1 second' where key = $1", [key])
  await drainOriginals(admin, store, { batch: 1000 })
  expect(await store.size(key ?? "")).toBeUndefined()
})

it("queues an added picture's object for removal when its account is deleted", async () => {
  const email = "media-leaving@example.com"
  const leaving = await signInByCode(base, mails, email)
  const id = `media-leaving${String(++sequence)}`
  await post("/doom/create", { deck: id }, leaving)
  await post("/decks/media/upload", { deck: id, bytes: bytes.length, sha256 }, leaving)
  const [key] = await keys(id)
  await admin.query("select session.delete_account($1)", [email])
  expect(await keys(id)).toEqual([])
  expect((await admin.query("select key from deck.original_delete where key = $1", [key])).rows).toEqual([{ key }])
})

it("refuses a picture a person's edit names by a web address or a brand, and keeps one the layer already holds", async () => {
  const id = await deck()
  const layer = "p:1"
  const edit = (once: string, writes: readonly unknown[]) =>
    post("/doom/edit", { deck: id, edit: { once, author: { kind: "person", id: "tab" }, writes } })
  let base: number | undefined
  const picture = (asset: string, extra: object = {}) => ({
    node: layer,
    prop: "fills",
    value: [{ kind: "image", asset, fit: "fill", ...extra }],
    ...(base === undefined ? {} : { base }),
  })
  const placed = await edit("place", [
    { node: layer, prop: "type", value: "shape" },
    { node: layer, prop: "parent", value: { id: "s:3", at: "a5" } },
    { node: layer, prop: "box", value: { x: 0, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false } },
    picture(sha256),
  ])
  expect(placed.json).toMatchObject({ ok: true })
  base = (placed.json as { rev: number }).rev
  for (const asset of ["https://example.com/a.png", "brand:example.com"])
    expect((await edit(`web ${asset}`, [picture(asset)])).json).toMatchObject({
      ok: false,
      refusal: "edit",
      refused: "shape",
      node: layer,
      prop: "fills",
    })
  const old = "https://example.com/old.png"
  await admin.query(
    `update deck.doom_node set node = jsonb_set(node, '{fills}', $3::jsonb) where deck = $1 and id = $2`,
    [id, layer, JSON.stringify(picture(old).value)],
  )
  expect((await edit("dim", [picture(old, { opacity: 0.5 })])).json).toMatchObject({ ok: true })
})

function crc(bytes: Buffer): number {
  let c = 0xffffffff
  for (const byte of bytes) {
    c ^= byte
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  return (c ^ 0xffffffff) >>> 0
}

function chunk(kind: string, data: Buffer): Buffer {
  const typed = Buffer.concat([Buffer.from(kind, "latin1"), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(crc(typed))
  return Buffer.concat([length, typed, sum])
}

function noisyPng(width: number, height: number): string {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 6, 0, 0, 0], 8)
  const rows = Buffer.concat(
    Array.from({ length: height }, () => Buffer.concat([Buffer.from([0]), randomBytes(width * 4)])),
  )
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ])
  return `data:image/png;base64,${png.toString("base64")}`
}

it("saves an embedded PNG figure with its layer and opens it again, and refuses any other data address", async () => {
  const id = await deck()
  const layer = "f:1"
  const large = noisyPng(400, 290)
  expect(large.length).toBeGreaterThan(embeddedPngLimits.chars * 0.9)
  expect(large.length).toBeLessThanOrEqual(embeddedPngLimits.chars)
  const edit = (once: string, writes: readonly unknown[]) =>
    post("/doom/edit", { deck: id, edit: { once, author: { kind: "person", id: "tab" }, writes } })
  const fill = (asset: string) => ({ node: layer, prop: "fills", value: [{ kind: "image", asset, fit: "fill" }] })
  const placed = await edit("place", [
    { node: layer, prop: "type", value: "shape" },
    { node: layer, prop: "parent", value: { id: "s:3", at: "a5" } },
    { node: layer, prop: "box", value: { x: 0, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false } },
    fill(embeddedPngArt),
  ])
  expect(placed.json).toMatchObject({ ok: true })
  const rev = (placed.json as { rev: number }).rev
  expect((await edit("large", [{ ...fill(large), base: rev }])).json).toMatchObject({ ok: true })
  const opened = await post("/doom/open", { deck: id })
  expect(opened.json).toMatchObject({ fold: { nodes: { [layer]: { fills: [{ kind: "image", asset: large }] } } } })
  const saved = (opened.json as { rev: number }).rev
  for (const asset of [
    "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
    "data:text/html,<script>alert(1)</script>",
    embeddedPngArt.replace("base64,", "base64, "),
    noisyPng(410, 300),
  ])
    expect((await edit(`bad ${asset.slice(0, 40)}`, [{ ...fill(asset), base: saved }])).json).toMatchObject({
      ok: false,
      refusal: "edit",
      node: layer,
      prop: "fills",
    })
})
