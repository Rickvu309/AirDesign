import {
  deckRoutes,
  doomRoutes,
  mediaViewPath,
  photoSizes,
  type PhotoSize,
  shareRoutes,
  storedPicture,
  templateRoutes,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { accountStoredSql, keepMedia, mediaKey, viewKeys } from "./doom/media.js"
import { drainOriginals } from "./doom/original.js"
import { drawingBudget } from "./platform/svg-draw.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

const limit = 30_000_000

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack({ accountLimits: { logoLookups: 120, decks: 100, stored: limit } })
})

afterAll(async () => {
  await stack.close()
})

const grain = (width: number, height: number, channels: 3 | 4 = 3) =>
  sharp({ create: { width, height, channels, background: "teal", noise: { type: "gaussian", mean: 128, sigma: 30 } } })

const view = (who: Person, deck: string, sha256: string, size?: string) =>
  fetch(new URL(`${mediaViewPath(deck, sha256)}${size === undefined ? "" : `&size=${size}`}`, stack.base), {
    headers: { cookie: who.cookie },
  })

const keysUnder = (key: string) => [...stack.store.objects.keys()].filter((each) => each.startsWith(key))

const keyOf = (who: Person, deck: string, sha256: string) => mediaKey(who.email, deck as never, storedPicture(sha256))

const copiesOf = (who: Person, deck: string, sha256: string) =>
  keysUnder(`${keyOf(who, deck, sha256)}.`).map((key) => stack.store.objects.get(key)!.byteLength)

async function shown(who: Person, deck: string, photo: Buffer | string, size: PhotoSize = "small") {
  const sha256 = typeof photo === "string" ? photo : await stack.upload(who, deck, photo)
  const before = copiesOf(who, deck, sha256).length
  expect((await view(who, deck, sha256, size)).status).toBe(200)
  await expect.poll(() => copiesOf(who, deck, sha256).length, { timeout: 30_000 }).toBe(before + 1)
  return Buffer.from(await (await view(who, deck, sha256, size)).arrayBuffer())
}

const total = async (who: Person) =>
  Number(
    (await stack.admin.query<{ total: string }>(`select ${accountStoredSql("$1")} as total`, [who.email])).rows[0]!
      .total,
  )

describe("a photo asked for at a small size", () => {
  it("comes as a copy that covers the size in a tenth of the bytes, while the plain view stays the original", async () => {
    const who = await stack.person("photographer")
    const deck = await stack.deckOf(who)
    const photo = await grain(4000, 3000).jpeg({ quality: 88 }).toBuffer()
    const sha256 = await stack.upload(who, deck, photo)
    for (const size of ["small", "large"] as const) {
      const copy = await shown(who, deck, sha256, size)
      const { width, height } = await sharp(copy).metadata()
      expect([width, height]).toEqual([photoSizes[size].width, (photoSizes[size].width * 3) / 4].map(Math.round))
      expect(copy.byteLength).toBeLessThan(photo.byteLength / (size === "small" ? 10 : 3))
    }
    for (const size of [undefined, "tiny"])
      expect(Buffer.from(await (await view(who, deck, sha256, size)).arrayBuffer()).equals(photo)).toBe(true)
  }, 60_000)

  it("stands upright, keeps its wide colours and keeps what is see-through", async () => {
    const who = await stack.person("careful")
    const deck = await stack.deckOf(who)
    const sideways = await grain(3000, 2000).withMetadata({ orientation: 6 }).jpeg().toBuffer()
    const upright = await sharp(await shown(who, deck, sideways)).metadata()
    expect(upright.height).toBeGreaterThan(upright.width)
    expect(upright.orientation).toBeUndefined()

    const wide = await grain(2000, 1500).withIccProfile("p3").jpeg().toBuffer()
    const kept = await sharp(await shown(who, deck, wide)).metadata()
    expect(kept.icc).toEqual((await sharp(wide).metadata()).icc)

    const square = await sharp({ create: { width: 600, height: 600, channels: 4, background: "black" } })
      .png()
      .toBuffer()
    const pierced = await grain(2000, 1500)
      .ensureAlpha()
      .composite([{ input: square, blend: "dest-out" }])
      .png()
      .toBuffer()
    const { data, info } = await sharp(await shown(who, deck, pierced))
      .raw()
      .toBuffer({ resolveWithObject: true })
    expect(info.channels).toBe(4)
    const alphaAt = (x: number, y: number) =>
      data[(Math.floor(y * info.height) * info.width + Math.floor(x * info.width)) * 4 + 3]
    expect([alphaAt(0.5, 0.5), alphaAt(0.05, 0.05)]).toEqual([0, 255])
  }, 60_000)
})

const svg = (lines: number, seed: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="white"/>${Array.from({ length: lines }, (_, at) => `<path d="M0 ${String((at * 7 + seed) % 1080)}L1920 ${String((at * 11) % 1080)}" stroke="black" stroke-width="2"/>`).join("")}</svg>`,
  )

async function readsOf(ask: () => Promise<Response>): Promise<number> {
  const read = stack.store.read
  let reads = 0
  stack.store.read = (key) => {
    reads += 1
    return read.call(stack.store, key)
  }
  try {
    expect((await ask()).status).toBe(200)
  } finally {
    stack.store.read = read
  }
  return reads
}

describe("a picture that gets no small copy", () => {
  const sizes = ["large", "small"] as const
  const asks = [60, 1200].flatMap((lines) =>
    (["placed by an agent", "uploaded"] as const).flatMap((how) =>
      [sizes, sizes.toReversed()].map((order) => ({ lines, how, order })),
    ),
  )

  it.each(asks)(
    "shows an SVG of $lines lines, $how, as sharp on a card as on the slide, asked $order",
    async ({ lines, how, order }) => {
      const who = await stack.person("drawer")
      const deck = await stack.deckOf(who)
      const drawing = svg(lines, asks.length)
      const kept =
        how === "uploaded" ? undefined : await keepMedia(stack.deck, deck as never, drawing, who.email, stack.store)
      if (kept?.ok === false) throw new Error(kept.refusal)
      const sha256 = kept?.sha256 ?? (await stack.upload(who, deck, drawing))
      const key = keyOf(who, deck, sha256)
      const card = stack.store.objects.get(`${key}.card`)
      const cards = []
      for (const size of order) cards.push(Buffer.from(await (await view(who, deck, sha256, size)).arrayBuffer()))
      const slide = Buffer.from(await (await view(who, deck, sha256)).arrayBuffer())
      expect(await sharp(slide).metadata()).toMatchObject({ format: "png", width: 4096, height: 2304 })
      expect(cards.map((shown) => shown.equals(slide))).toEqual([true, true])
      expect(slide.equals(stack.store.objects.get(`${key}.full`)!)).toBe(true)
      expect(stack.store.objects.get(`${key}.card`)).toEqual(card)
    },
    60_000,
  )

  it("answers a card with the stored card of an SVG and the small copy of a photo", async () => {
    const who = await stack.person("opener")
    const deck = await stack.deckOf(who)
    const kept = await keepMedia(stack.deck, deck as never, svg(60, 1), who.email, stack.store)
    if (!kept.ok) throw new Error(kept.refusal)
    const card = Buffer.from(await (await view(who, deck, kept.sha256, "card")).arrayBuffer())
    expect(card.equals(stack.store.objects.get(`${keyOf(who, deck, kept.sha256)}.card`)!)).toBe(true)
    expect(await sharp(card).metadata()).toMatchObject({ format: "png", width: 512, height: 288 })
    const photo = await stack.upload(who, deck, await grain(4000, 3000).jpeg().toBuffer())
    const small = await shown(who, deck, photo)
    expect(Buffer.from(await (await view(who, deck, photo, "card")).arrayBuffer()).equals(small)).toBe(true)
  }, 60_000)

  it("costs no more storage reads than the picture itself, once a large GIF or SVG is known", async () => {
    const who = await stack.person("reader")
    const deck = await stack.deckOf(who)
    const little = await grain(200, 150).jpeg().toBuffer()
    const pictures = { little, gif: await grain(600, 400).gif().toBuffer(), svg: svg(1200, 3) }
    expect(Object.values(pictures).map((bytes) => bytes.byteLength > 50_000)).toEqual([false, true, true])
    for (const [kind, picture] of Object.entries(pictures)) {
      const sha256 = await stack.upload(who, deck, picture)
      await view(who, deck, sha256)
      if (kind !== "little") await view(who, deck, sha256, "small")
      expect([kind, await readsOf(() => view(who, deck, sha256, "small"))]).toEqual([kind, 1])
      expect([kind, await readsOf(() => view(who, deck, sha256))]).toEqual([kind, 1])
    }
  }, 60_000)
})

describe("a small copy's place in its owner's storage", () => {
  it("costs its owner nothing, sits where a drawing of the photo would, and goes when the file is deleted", async () => {
    const who = await stack.person("keeper")
    const deck = await stack.deckOf(who)
    const sha256 = await stack.upload(who, deck, await grain(2400, 1600).jpeg().toBuffer())
    const before = await total(who)
    await shown(who, deck, sha256, "small")
    await shown(who, deck, sha256, "large")
    expect(await total(who)).toBe(before)
    const key = keyOf(who, deck, sha256)
    expect(new Set(keysUnder(key))).toEqual(new Set([key, ...viewKeys(key)]))
    expect(await stack.post(deckRoutes.trash.path, { deck }, who)).toMatchObject({ ok: true })
    expect(await stack.post(deckRoutes.delete.path, { decks: [deck] }, who)).toMatchObject({ ok: true })
    await drainOriginals(stack.deck, stack.store, { owner: who.email })
    expect(keysUnder(key)).toEqual([])
  }, 60_000)

  it("is kept for an account with no room left, which stays at its limit", async () => {
    const who = await stack.person("full")
    const deck = await stack.deckOf(who)
    const photo = await grain(2400, 1600).jpeg().toBuffer()
    const sha256 = await stack.upload(who, deck, photo)
    await stack.admin.query("insert into deck.media (key, deck, sha256, bytes, account) values ($1, $2, $3, $4, $5)", [
      `filled/${who.email}`,
      deck,
      "f".repeat(64),
      limit - (await total(who)),
      who.email,
    ])
    expect((await shown(who, deck, sha256)).byteLength).toBeLessThan(photo.byteLength / 2)
    expect(await total(who)).toBe(limit)
  }, 60_000)

  it("stays behind when the photo is copied into another file, and is not charged there", async () => {
    const who = await stack.person("copier")
    const deck = await stack.deckOf(who)
    const sha256 = await stack.upload(who, deck, await grain(2400, 1600).jpeg().toBuffer())
    expect((await stack.paintImage(who, deck, "p:1", sha256)).ok).toBe(true)
    await shown(who, deck, sha256)
    const template = await stack.seedTemplate(deck, who)
    expect(await stack.post(templateRoutes.publish.path, { template }, who)).toMatchObject({ ok: true })
    const used = (await stack.post(templateRoutes.use.path, { template }, who)) as { ok: boolean; deck?: string }
    expect(used.ok).toBe(true)
    expect(copiesOf(who, used.deck!, sha256)).toEqual([])
    const { rows } = await stack.admin.query<{ charged: string }>(
      "select sum(view_bytes) as charged from deck.media where account = $1",
      [who.email],
    )
    expect(Number(rows[0]!.charged)).toBe(0)
  }, 60_000)

  it("is still made once its owner's drawing time is spent", async () => {
    const who = await stack.person("spent")
    const deck = await stack.deckOf(who)
    const photo = await grain(2400, 1600).jpeg().toBuffer()
    drawingBudget.spend(who.email, 24 * 3_600_000)
    expect((await shown(who, deck, photo)).byteLength).toBeLessThan(photo.byteLength / 2)
  }, 60_000)
})

describe("who may see a small copy", () => {
  it("is who may see the photo: a viewer loses it when the deck stops showing it", async () => {
    const owner = await stack.person("owner")
    const viewer = await stack.person("viewer")
    const stranger = await stack.person("stranger")
    const deck = await stack.deckOf(owner)
    await stack.post(shareRoutes.share.path, { deck, email: viewer.email, role: "can-view" }, owner)
    const sha256 = await stack.upload(owner, deck, await grain(2000, 1500).jpeg().toBuffer())
    expect((await stack.paintImage(owner, deck, "p:1", sha256)).ok).toBe(true)
    const statuses = () =>
      Promise.all([owner, viewer, stranger].map(async (who) => (await view(who, deck, sha256, "small")).status))
    expect(await statuses()).toEqual([200, 200, 404])
    const { rev } = await stack.post(doomRoutes.open.path, { deck }, owner)
    await stack.edit(owner, deck, [{ node: doom.nodeId("p:1"), prop: "hidden", value: true, base: rev } as never])
    expect(await statuses()).toEqual([200, 404, 404])
  }, 60_000)
})
