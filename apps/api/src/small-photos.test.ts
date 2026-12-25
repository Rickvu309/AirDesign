import { crc32 } from "node:zlib"

import {
  deckRoutes,
  doomRoutes,
  mediaViewPath,
  photoSizes,
  type PhotoSize,
  shareRoutes,
  storedPicture,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { accountStoredSql, mediaKey, photoKeys } from "./doom/media.js"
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

async function shown(who: Person, deck: string, photo: Buffer | string, size: PhotoSize = "small") {
  const sha256 = typeof photo === "string" ? photo : await stack.upload(who, deck, photo)
  const answer = await view(who, deck, sha256, size)
  expect(answer.status).toBe(200)
  return Buffer.from(await answer.arrayBuffer())
}

const total = async (who: Person) =>
  Number(
    (await stack.admin.query<{ total: string }>(`select ${accountStoredSql("$1")} as total`, [who.email])).rows[0]!
      .total,
  )

const copiesOf = (who: Person, deck: string, sha256: string) =>
  photoKeys(mediaKey(who.email, deck as never, storedPicture(sha256))).flatMap((key) => {
    const bytes = stack.store.objects.get(key)
    return bytes === undefined ? [] : [bytes.byteLength]
  })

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

  it("stays whole when it moves, or when it is already small", async () => {
    const who = await stack.person("mover")
    const deck = await stack.deckOf(who)
    const still = await grain(900, 700).png().toBuffer()
    const control = Buffer.concat([Buffer.from("acTL"), Buffer.from([0, 0, 0, 1, 0, 0, 0, 0])])
    const checked = Buffer.alloc(4)
    checked.writeUInt32BE(crc32(control))
    const moves = Buffer.concat([
      still.subarray(0, 33),
      Buffer.from([0, 0, 0, 8]),
      control,
      checked,
      still.subarray(33),
    ])
    const frames = await Promise.all([1, 2].map(() => grain(900, 700).png().toBuffer()))
    const moving = sharp(frames, { join: { animated: true } })
    for (const photo of [moves, await moving.clone().gif().toBuffer(), await moving.clone().webp().toBuffer()])
      expect((await shown(who, deck, photo)).equals(photo)).toBe(true)
    const icon = await grain(120, 90).png().toBuffer()
    expect((await shown(who, deck, icon)).equals(icon)).toBe(true)
  }, 60_000)
})

describe("thirty cards that ask for their photos at the same time", () => {
  it("all get small copies, each made once", async () => {
    const who = await stack.person("gallery")
    const deck = await stack.deckOf(who)
    const photos = await Promise.all(
      Array.from({ length: 30 }, (_, at) =>
        grain(1600, 1200)
          .tint({ r: at * 8, g: 90, b: 120 })
          .jpeg()
          .toBuffer(),
      ),
    )
    const names: string[] = []
    for (const photo of photos) names.push(await stack.upload(who, deck, photo))
    const answers = await Promise.all([...names, ...names].map((name) => view(who, deck, name, "small")))
    const sizes = await Promise.all(answers.map(async (answer) => (await answer.arrayBuffer()).byteLength))
    expect(sizes.filter((bytes, at) => bytes * 2 > photos[at % 30]!.byteLength)).toEqual([])
    expect(names.map((name) => copiesOf(who, deck, name).length)).toEqual(names.map(() => 1))
  }, 120_000)
})

describe("a small copy's place in its owner's storage", () => {
  it("is counted when it is kept and goes when the file is deleted", async () => {
    const who = await stack.person("keeper")
    const deck = await stack.deckOf(who)
    const photo = await grain(2400, 1600).jpeg().toBuffer()
    const sha256 = await stack.upload(who, deck, photo)
    const before = await total(who)
    await shown(who, deck, sha256, "small")
    await shown(who, deck, sha256, "large")
    const copies = copiesOf(who, deck, sha256)
    expect(copies).toHaveLength(2)
    expect((await total(who)) - before).toBe(copies[0]! + copies[1]!)
    expect(await stack.post(deckRoutes.trash.path, { deck }, who)).toMatchObject({ ok: true })
    expect(await stack.post(deckRoutes.delete.path, { decks: [deck] }, who)).toMatchObject({ ok: true })
    await drainOriginals(stack.deck, stack.store, { owner: who.email })
    expect(copiesOf(who, deck, sha256)).toEqual([])
  }, 60_000)

  it("is still shown, but not kept, for an account with no room left", async () => {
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
    expect(copiesOf(who, deck, sha256)).toEqual([])
    expect(await total(who)).toBe(limit)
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
