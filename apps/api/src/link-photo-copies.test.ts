import {
  deckRoutes,
  doomRoutes,
  guestMediaPath,
  presentMediaPath,
  presentRoutes,
  shareRoutes,
  storedPicture,
} from "@airdesign/catalog"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { mediaKey } from "./doom/media.js"
import { ask } from "./testing/harness.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
})

afterAll(async () => {
  await stack.close()
})

const photo = () =>
  sharp({
    create: {
      width: 3000,
      height: 2000,
      channels: 3,
      background: "teal",
      noise: { type: "gaussian", mean: 128, sigma: 30 },
    },
  })
    .jpeg({ quality: 88 })
    .toBuffer()

const drawing = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><path d="M0 0L1920 1080" stroke="black"/></svg>`,
)

type Path = (sha256: string, card?: boolean) => string

const present = {
  link: "a present link",
  open: async (deck: string): Promise<Path> => {
    const { token } = await stack.post(presentRoutes.link.path, { deck, on: true }, owner)
    return (sha256, card) => presentMediaPath(String(token), sha256, card)
  },
  close: (deck: string) => stack.post(presentRoutes.link.path, { deck, on: false }, owner),
}
const shared = {
  link: "a shared link",
  open: async (deck: string): Promise<Path> => {
    await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-view" }, owner)
    return (sha256, card) => guestMediaPath(deck, sha256, card)
  },
  close: (deck: string) => stack.post(shareRoutes.link.path, { deck, access: "restricted", role: "can-view" }, owner),
}

const get = (path: string) => fetch(new URL(path, stack.base), { redirect: "manual" })
const bytesOf = async (path: string) => Buffer.from(await (await get(path)).arrayBuffer())

async function shows(deck: string, sha256: string, node = "p:1") {
  expect((await stack.paintImage(owner, deck, node, sha256)).ok).toBe(true)
}

const copyKey = (deck: string, sha256: string) => `${mediaKey(owner.email, deck as never, storedPicture(sha256))}.card`

async function copied(path: Path, deck: string, sha256: string): Promise<void> {
  await get(path(sha256, true))
  await expect.poll(() => stack.store.objects.has(copyKey(deck, sha256)), { timeout: 30_000 }).toBe(true)
}

async function refused(path: string) {
  const answer = await get(path)
  expect([answer.status, answer.headers.get("cache-control"), (await answer.arrayBuffer()).byteLength]).toEqual([
    404,
    "no-store",
    0,
  ])
}

describe.each([present, shared])("$link", ({ open, close }) => {
  it("answers a photo's small copy under its own address, and the plain address stays the original", async () => {
    const deck = await stack.deckOf(owner)
    const original = await photo()
    const sha256 = await stack.upload(owner, deck, original)
    await shows(deck, sha256)
    const path = await open(deck)
    await copied(path, deck, sha256)
    expect(path(sha256, true)).not.toBe(path(sha256))
    const [small, whole] = [await get(path(sha256, true)), await get(path(sha256))]
    for (const answer of [small, whole])
      expect(Object.fromEntries(answer.headers)).toMatchObject({
        "cache-control": "private, max-age=31536000, immutable",
        "x-robots-tag": "noindex, nofollow",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; sandbox",
      })
    const copy = Buffer.from(await small.arrayBuffer())
    expect(await sharp(copy).metadata()).toMatchObject({ format: "webp", width: 854 })
    expect(copy.byteLength).toBeLessThan(original.byteLength / 10)
    expect(Buffer.from(await whole.arrayBuffer()).equals(original)).toBe(true)
  }, 60_000)

  it("answers a drawing's stored 512 px picture", async () => {
    const deck = await stack.deckOf(owner)
    const sha256 = await stack.upload(owner, deck, drawing)
    await shows(deck, sha256)
    const path = await open(deck)
    expect(await sharp(await bytesOf(path(sha256, true))).metadata()).toMatchObject({ format: "png", width: 512 })
    expect(await sharp(await bytesOf(path(sha256))).metadata()).toMatchObject({ width: 4096 })
  }, 60_000)

  it("answers nothing for a photo that has no small copy, a film's file or a size nobody makes", async () => {
    const deck = await stack.deckOf(owner)
    const tiny = await stack.upload(
      owner,
      deck,
      await sharp(await photo())
        .resize(60)
        .png()
        .toBuffer(),
    )
    await shows(deck, tiny)
    const path = await open(deck)
    expect((await get(path(tiny))).status).toBe(200)
    await refused(path(tiny, true))
    for (const size of ["small", "full", "large", "", "card&size=full"]) await refused(`${path(tiny)}&size=${size}`)

    const film = await stack.upload(owner, deck, await photo())
    await shows(deck, film, "p:2")
    await stack.admin.query(`update deck.media set film = '{"kind":"video"}' where deck = $1 and sha256 = $2`, [
      deck,
      film,
    ])
    await refused(path(film, true))
  }, 60_000)

  it("never answers a copy the original's own address would refuse, even one already made", async () => {
    const deck = await stack.deckOf(owner)
    const other = await stack.deckOf(owner)
    const [first, second, elsewhere] = [
      await stack.upload(owner, deck, await photo()),
      await stack.upload(owner, deck, await photo()),
      await stack.upload(owner, other, await photo()),
    ]
    await shows(deck, first)
    const path = await open(deck)
    await copied(path, deck, first)
    await refused(path(second, true))
    await refused(path(elsewhere, true))
    expect([...stack.store.objects.keys()].filter((key) => key === copyKey(deck, second))).toEqual([])

    const hidden = async (value: boolean) =>
      expect((await stack.edit(owner, deck, [{ node: "p:1", prop: "hidden", value }] as never)).ok).toBe(true)
    await hidden(true)
    await refused(path(first, true))
    await hidden(false)
    expect((await get(path(first, true))).status).toBe(200)

    expect((await close(deck)).ok).toBe(true)
    await refused(path(first, true))
    const again = await open(deck)
    expect((await get(again(first, true))).status).toBe(200)

    const { rev } = await stack.post(doomRoutes.open.path, { deck }, owner)
    const swap = [{ node: "p:1", prop: "fills", base: rev, value: [{ kind: "image", asset: second, fit: "fill" }] }]
    expect((await stack.edit(owner, deck, swap as never)).ok).toBe(true)
    await refused(again(first, true))
    expect(await stack.post(deckRoutes.trash.path, { deck }, owner)).toMatchObject({ ok: true })
    await refused(again(second, true))
  }, 60_000)

  it("makes one copy however many visitors ask at once", async () => {
    const deck = await stack.deckOf(owner)
    const sha256 = await stack.upload(owner, deck, await photo())
    await shows(deck, sha256)
    const path = await open(deck)
    const write = stack.store.write
    const written: string[] = []
    stack.store.write = (key, bytes) => {
      written.push(key)
      return write.call(stack.store, key, bytes)
    }
    try {
      await Promise.all(Array.from({ length: 24 }, () => ask(stack.base, "GET", path(sha256, true))))
      await expect.poll(() => written.length, { timeout: 30_000 }).toBeGreaterThan(0)
      await Promise.all(Array.from({ length: 24 }, () => ask(stack.base, "GET", path(sha256, true))))
      expect(written).toEqual([copyKey(deck, sha256)])
    } finally {
      stack.store.write = write
    }
  }, 60_000)
})
