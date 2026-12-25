import { createHash, randomBytes } from "node:crypto"

import { type DeckId, deckRoutes, mediaViewPath, storedPicture, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { accountStoredSql, drawingRoom, keepMedia, mediaKey, storedMedia, viewKeys } from "./doom/media.js"
import { drawingBudget } from "./platform/svg-draw.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

const limit = 6_000_000

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack({ accountLimits: { logoLookups: 120, decks: 100, stored: limit } })
})

afterAll(async () => {
  await stack.close()
})

const logoOf = (label: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="${String(10 + (label.length % 80))}" height="90" fill="navy"/><text x="1" y="1">${label}</text></svg>`,
  )

const sha = (bytes: Uint8Array) => storedPicture(createHash("sha256").update(bytes).digest("hex"))

async function total(email: string): Promise<number> {
  return Number(
    (await stack.admin.query<{ total: string }>(`select ${accountStoredSql("$1")} as total`, [email])).rows[0]!.total,
  )
}

async function keysOf(email: string): Promise<readonly string[]> {
  const { rows } = await stack.admin.query<{ key: string }>(
    `select key from deck.media where account = $1
     union all select m.key from deck.template_media m join deck.template t on t.id = m.template_id where t.owner = $1`,
    [email],
  )
  return rows.map((row) => row.key)
}

async function stored(email: string): Promise<number> {
  let bytes = 0
  for (const key of await keysOf(email))
    for (const each of [key, ...viewKeys(key)]) bytes += stack.store.objects.get(each)?.byteLength ?? 0
  return bytes
}

async function editBytes(email: string): Promise<number> {
  const { rows } = await stack.admin.query<{ bytes: string }>(
    `select ${accountStoredSql("$1")} - coalesce((select sum(bytes + view_bytes) from deck.media where account = $1), 0)
       - coalesce((select sum(m.bytes + m.view_bytes) from deck.template_media m join deck.template t on t.id = m.template_id where t.owner = $1), 0) as bytes`,
    [email],
  )
  return Number(rows[0]!.bytes)
}

async function fillTo(who: Person, deck: string, left: number): Promise<void> {
  const fill = limit - left - (await total(who.email))
  if (fill <= 0) return
  for (let rest = fill; rest > 0; rest -= doom.limits.media - 1) {
    const bytes = Math.min(rest, doom.limits.media - 1)
    const key = `filled/${randomBytes(6).toString("hex")}`
    await stack.admin.query("insert into deck.media (key, deck, sha256, bytes, account) values ($1, $2, $3, $4, $5)", [
      key,
      deck,
      sha(Buffer.from(key)),
      bytes,
      who.email,
    ])
    stack.store.objects.set(key, new Uint8Array(bytes))
  }
}

async function placed(who: Person, deck: string, asset: string) {
  return stack.edit(who, deck, [
    { node: doom.nodeId("c9:1"), prop: "type", value: "shape" },
    { node: doom.nodeId("c9:1"), prop: "parent", value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) } },
    {
      node: doom.nodeId("c9:1"),
      prop: "box",
      value: { x: 0, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false },
    },
    { node: doom.nodeId("c9:1"), prop: "fills", value: [{ kind: "image", asset, fit: "fill" }] },
  ])
}

describe("a new picture is kept only when it and its drawings fit its uploader's limit", () => {
  it("refuses an agent's tiny SVG whose drawings would pass the limit, and keeps nothing of it", async () => {
    const who = await stack.person("tiny")
    const deck = await stack.deckOf(who)
    const logo = logoOf("tiny")
    await fillTo(who, deck, logo.length + 1_000)
    const before = await total(who.email)
    const kept = await keepMedia(stack.deck, deck as DeckId, logo, who.email, stack.store, limit)
    expect(kept).toEqual({ ok: false, refusal: "limit" })
    expect(await total(who.email)).toBe(before)
    const key = mediaKey(who.email, deck as DeckId, sha(logo))
    expect([key, ...viewKeys(key)].filter((each) => stack.store.objects.has(each))).toEqual([])
  }, 60_000)

  it("keeps an agent's SVG with its drawings and counts exactly what is stored", async () => {
    const who = await stack.person("roomy")
    const deck = await stack.deckOf(who)
    const logo = logoOf("roomy")
    expect(await keepMedia(stack.deck, deck as DeckId, logo, who.email, stack.store, limit)).toMatchObject({ ok: true })
    const key = mediaKey(who.email, deck as DeckId, sha(logo))
    expect(viewKeys(key).every((each) => stack.store.objects.has(each))).toBe(true)
    expect(await total(who.email)).toBe((await stored(who.email)) + (await editBytes(who.email)))
    expect(await stored(who.email)).toBeGreaterThan(logo.length * 10)
  }, 60_000)

  it("keeps nothing of an SVG the child cannot draw, and charges nothing for it", async () => {
    const who = await stack.person("undrawable")
    const deck = await stack.deckOf(who)
    const many = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">${'<rect width="1" height="1"/>'.repeat(doom.limits.svgElements + 1)}</svg>`,
    )
    const before = await total(who.email)
    expect(await keepMedia(stack.deck, deck as DeckId, many, who.email, stack.store, limit)).toEqual({
      ok: false,
      refusal: "size",
    })
    expect(await total(who.email)).toBe(before)
    const key = mediaKey(who.email, deck as DeckId, sha(many))
    expect([key, ...viewKeys(key)].filter((each) => stack.store.objects.has(each))).toEqual([])
  }, 60_000)

  it("asks a tab's upload to leave room for its drawings, to the byte", async () => {
    const who = await stack.person("edge")
    const deck = await stack.deckOf(who)
    const logo = logoOf("edge")
    const ask = () => stack.post(deckRoutes.mediaUpload.path, { deck, bytes: logo.length, sha256: sha(logo) }, who)
    await fillTo(who, deck, logo.length + drawingRoom(limit) - 1)
    expect(await ask()).toEqual({ ok: false, refusal: "limit" })
    await stack.admin.query("delete from deck.media where account = $1 and key like 'filled/%'", [who.email])
    await fillTo(who, deck, logo.length + drawingRoom(limit))
    expect(await ask()).toMatchObject({ ok: true })
  }, 60_000)

  it("draws a tab's picture only inside its uploader's limit, and shows nothing past it", async () => {
    const who = await stack.person("tab")
    const deck = await stack.deckOf(who)
    const logo = logoOf("tab")
    const asset = await stack.upload(who, deck, logo)
    expect(await placed(who, deck, asset)).toMatchObject({ ok: true })
    await fillTo(who, deck, 1_000)
    const before = await total(who.email)
    const viewed = await fetch(new URL(mediaViewPath(deck, sha(logo)), stack.base), { headers: { cookie: who.cookie } })
    expect(viewed.status).toBe(404)
    expect(await total(who.email)).toBe(before)
    const key = mediaKey(who.email, deck as DeckId, sha(logo))
    expect(viewKeys(key).filter((each) => stack.store.objects.has(each))).toEqual([])
  }, 60_000)
})

describe("a picture that already existed is drawn for every viewer, whatever its owner's total", () => {
  it("draws an old deck's SVG on its first view past its owner's limit and counts it", async () => {
    const who = await stack.person("old")
    const deck = await stack.deckOf(who)
    const logo = logoOf("old picture")
    await stack.upload(who, deck, logo)
    await stack.admin.query("update deck.media set fits = false where deck = $1", [deck])
    await fillTo(who, deck, 0)
    const view = await storedMedia(stack.deck, deck as DeckId, sha(logo), stack.store, limit, "card")
    expect(view instanceof Uint8Array && doom.mediaTypeOf(view)).toBe("image/png")
    expect(await total(who.email)).toBeGreaterThan(limit)
    expect(await total(who.email)).toBe((await stored(who.email)) + (await editBytes(who.email)))
  }, 60_000)
})

describe("copies carry their drawings and fit their maker's limit", () => {
  async function templateOf(who: Person) {
    const deck = await stack.deckOf(who)
    const logo = logoOf(`template ${who.email}`)
    const kept = await keepMedia(stack.deck, deck as DeckId, logo, who.email, stack.store, limit)
    if (!kept.ok) throw new Error(JSON.stringify(kept))
    expect(await placed(who, deck, kept.sha256)).toMatchObject({ ok: true })
    const template = await stack.seedTemplate(deck, who)
    expect(await stack.post(templateRoutes.publish.path, { template }, who)).toMatchObject({ ok: true })
    return { deck, template }
  }

  it("charges a template's drawings to its maker and gives them back when it is deleted", async () => {
    const maker = await stack.person("maker")
    const { deck, template } = await templateOf(maker)
    const held = await stack.admin.query<{ view_bytes: string; key: string }>(
      "select view_bytes, key from deck.template_media where template_id = $1",
      [template],
    )
    expect(Number(held.rows[0]!.view_bytes)).toBeGreaterThan(0)
    expect(await total(maker.email)).toBe((await stored(maker.email)) + (await editBytes(maker.email)))
    expect(await stack.post(deckRoutes.trash.path, { deck }, maker)).toMatchObject({ ok: true })
    expect(await total(maker.email)).toBe((await stored(maker.email)) + (await editBytes(maker.email)))
    expect(await stack.post(deckRoutes.delete.path, { decks: [deck] }, maker)).toMatchObject({ ok: true })
    expect(await keysOf(maker.email)).toEqual([])
    expect(await total(maker.email)).toBe(await editBytes(maker.email))
  }, 60_000)

  it("refuses a deck from a template whose pictures and drawings pass its maker's limit, and makes one with room", async () => {
    const author = await stack.person("author")
    const { template } = await templateOf(author)
    await stack.post(templateRoutes.visibility.path, { template, visibility: "everyone" }, author)
    const user = await stack.person("user")
    const own = await stack.deckOf(user)
    await fillTo(user, own, 2_000)
    expect(await stack.post(templateRoutes.use.path, { template }, user)).toMatchObject({ ok: false, refusal: "limit" })
    await stack.admin.query("delete from deck.media where account = $1 and key like 'filled/%'", [user.email])
    const used = await stack.post(templateRoutes.use.path, { template }, user)
    expect(used).toMatchObject({ ok: true })
    const copies = await stack.admin.query<{ view_bytes: string }>(
      "select view_bytes from deck.media where account = $1",
      [user.email],
    )
    expect(copies.rows.map((row) => Number(row.view_bytes) > 0)).toEqual([true])
    expect(await total(user.email)).toBe((await stored(user.email)) + (await editBytes(user.email)))
  }, 60_000)
})

describe("a first drawing of a new picture spends its uploader's drawing time", () => {
  it("answers busy for a new picture once its uploader has spent their time, and still draws one from before", async () => {
    const who = await stack.person("spender")
    const deck = await stack.deckOf(who)
    const fresh = logoOf("spent new")
    const before = logoOf("spent before picture")
    await stack.upload(who, deck, fresh)
    await stack.upload(who, deck, before)
    await stack.admin.query("update deck.media set fits = false where deck = $1 and sha256 = $2", [deck, sha(before)])
    drawingBudget.spend(who.email, 24 * 3_600_000)
    const view = (logo: Buffer) =>
      fetch(new URL(mediaViewPath(deck, sha(logo)), stack.base), { headers: { cookie: who.cookie } })
    const later = globalThis.setTimeout
    const step = 250
    let steps = 0
    const paused = vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void, ms?: number) => {
      if (ms !== step) return later(run, ms)
      steps += 1
      return later(run, 0)
    }) as typeof setTimeout)
    expect((await view(fresh).finally(() => paused.mockRestore())).status).toBe(503)
    expect((steps * step) / 1_000).toBeCloseTo(30, 0)
    const old = await view(before)
    expect(old.status).toBe(200)
    expect(old.headers.get("content-type")).toBe("image/png")
  }, 60_000)
})
