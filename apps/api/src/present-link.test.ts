import { createHash, randomBytes } from "node:crypto"
import {
  deckRoutes,
  doomRoutes,
  presentFoldPath,
  presentMediaPath,
  presentRoutes,
  shareRoutes,
} from "@airdesign/catalog"
import { orderKeyBetween } from "@airdesign/doom"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { openSql } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { ask, postgresInfo } from "./testing/harness.js"
import { type Answer, type Person, type SharingStack, sharingStack, words } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person
let editor: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
  editor = await stack.person("editor")
})

afterAll(async () => {
  await stack.close()
})

const link = (deck: string, on: boolean, who = owner) => stack.post(presentRoutes.link.path, { deck, on }, who)
const tokenOf = async (deck: string) => (await link(deck, true)).token as string
const watch = (token: string) => ask(stack.base, "GET", presentFoldPath(token))
const picture = (token: string, sha256: string) => ask(stack.base, "GET", presentMediaPath(token, sha256))
const square = (side: number) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${String(side)}" height="${String(side)}"/>`)
const people = (deck: string, who: Person) => stack.post(shareRoutes.people.path, { deck }, who)

const keys = [orderKeyBetween(null, null)]
for (let at = 0; at < 3; at += 1) keys.push(orderKeyBetween(keys.at(-1)!, null))
const slide = (id: string, at: number, extra: Record<string, unknown> = {}) => [
  { node: id, prop: "type", value: "slide" },
  { node: id, prop: "parent", value: { id: startIds.row, at: keys[at] } },
  ...Object.entries(extra).map(([prop, value]) => ({ node: id, prop, value })),
]

async function fourSlides(): Promise<string> {
  const deck = await stack.deckOf(owner)
  const landed = await stack.edit(owner, deck, [
    { node: startIds.slide, prop: "notes", value: words("Only the presenter reads this") },
    { node: "b:1", prop: "type", value: "frame" },
    { node: "b:1", prop: "parent", value: { id: startIds.slide, at: keys[1] } },
    { node: "b:1", prop: "origin", value: { block: "kpi", props: { value: "$47.3M ACQUISITION PRICE" } } },
    { node: "h:1", prop: "type", value: "shape" },
    { node: "h:1", prop: "parent", value: { id: startIds.slide, at: orderKeyBetween(null, null) } },
    { node: "h:1", prop: "hidden", value: true },
    ...slide("k:1", 1, { skipped: true }),
    ...slide("k:2", 2, { hidden: true }),
    ...slide("k:3", 3),
  ] as never)
  expect(landed.ok).toBe(true)
  return deck
}

describe("a present link", () => {
  it("answers the same token on every copy and a new one after it is turned off", async () => {
    const deck = await stack.deckOf(owner)
    const first = await tokenOf(deck)
    expect(first).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(await tokenOf(deck)).toBe(first)
    expect(await link(deck, false)).toEqual({ ok: true, deck, token: null })
    const second = await tokenOf(deck)
    expect(second).not.toBe(first)
    expect((await watch(first)).status).toBe(404)
    expect((await watch(second)).status).toBe(200)
  })

  it("never turns on for a page, and turning it off there is harmless", async () => {
    const deck = `page${randomBytes(6).toString("hex")}`
    expect(await stack.post(doomRoutes.create.path, { deck, product: "page" }, owner)).toMatchObject({ ok: true })
    const refused = await link(deck, true)
    expect(refused).toEqual({ ok: false, refusal: "field" })
    expect(presentRoutes.link.result(refused)).toEqual({ ok: false, refusal: "field" })
    expect(await link(deck, true, editor)).toEqual({ ok: false, refusal: "owner" })
    expect((await people(deck, owner)).present).toBeNull()
    expect(await link(deck, false)).toEqual({ ok: true, deck, token: null })
  })

  it("shows nothing for a token that is already on a page", async () => {
    const deck = await fourSlides()
    const token = await tokenOf(deck)
    expect((await watch(token)).status).toBe(200)
    const db = new Client({ connectionString: (await postgresInfo()).admin })
    await db.connect()
    try {
      await db.query("update deck.doom set product = 'page' where id = $1", [deck])
    } finally {
      await db.end()
    }
    expect((await watch(token)).status).toBe(404)
  })

  it("mints one token when two copies race", async () => {
    const deck = await stack.deckOf(owner)
    const tokens = await Promise.all([tokenOf(deck), tokenOf(deck), tokenOf(deck)])
    expect(new Set(tokens).size).toBe(1)
  })

  it("plays to anyone without a session, without notes, skipped or hidden slides and history", async () => {
    const deck = await fourSlides()
    const shown = await watch(await tokenOf(deck))
    expect(shown.status).toBe(200)
    expect(shown.headers["cache-control"]).toBe("no-store")
    expect(shown.headers["x-robots-tag"]).toBe("noindex, nofollow")
    const answer = shown.json as Answer
    expect(answer).toMatchObject({ ok: true, name: expect.any(String), rev: expect.any(Number) })
    const nodes = Object.keys(answer.fold.nodes)
    expect(nodes).toEqual(expect.arrayContaining([startIds.slide, "k:3"]))
    for (const gone of ["h:1", "k:1", "k:2"]) expect(nodes).not.toContain(gone)
    expect(shown.text).not.toContain("Only the presenter reads this")
    expect(shown.text).not.toContain('"notes"')
    expect(shown.text).not.toContain("$47.3M ACQUISITION PRICE")
    expect(shown.text).not.toContain('"origin"')
    expect(answer.fold).toMatchObject({ revs: {}, onces: {}, runs: {} })
  })

  it("answers missing for a trashed deck, an unknown token and a malformed one", async () => {
    const deck = await stack.deckOf(owner)
    const token = await tokenOf(deck)
    expect(await stack.post(deckRoutes.trash.path, { deck }, owner)).toMatchObject({ ok: true })
    const trashed = await watch(token)
    expect(trashed.status).toBe(404)
    expect(trashed.json).toEqual({ ok: false, refusal: "missing" })
    expect(trashed.headers["x-robots-tag"]).toBe("noindex, nofollow")
    expect(await link(deck, true)).toEqual({ ok: false, refusal: "deck" })
    expect((await watch("A".repeat(22))).status).toBe(404)
    expect((await watch("short")).status).toBe(404)
  })

  it("lets only the owner turn it on or off and tells only the owner about it", async () => {
    const deck = await stack.deckOf(owner)
    expect((await stack.post(shareRoutes.share.path, { deck, email: editor.email, role: "can-edit" }, owner)).ok).toBe(
      true,
    )
    expect(await link(deck, true, editor)).toEqual({ ok: false, refusal: "owner" })
    expect((await people(deck, owner)).present).toBeNull()
    const token = await tokenOf(deck)
    expect(await link(deck, false, editor)).toEqual({ ok: false, refusal: "owner" })
    expect((await watch(token)).status).toBe(200)
    expect((await people(deck, owner)).present).toBe(token)
    expect(await people(deck, editor)).not.toHaveProperty("present")
    expect(await link("nosuchdeck", true)).toEqual({ ok: false, refusal: "deck" })
  })

  it("serves only the pictures its shown slides paint, unlisted", async () => {
    const deck = await fourSlides()
    const sha = await stack.upload(owner, deck, square(3))
    const hiddenSha = await stack.upload(owner, deck, square(4))
    const unplacedSha = await stack.upload(owner, deck, square(6))
    const fill = (asset: string) => [{ kind: "image", asset, fit: "fill" }]
    const placed = await stack.edit(owner, deck, [
      { node: "b:1", prop: "fills", value: fill(sha) },
      { node: "h:1", prop: "fills", value: fill(hiddenSha) },
    ] as never)
    expect(placed.ok).toBe(true)
    const other = await stack.deckOf(owner)
    const otherSha = await stack.upload(owner, other, square(5))
    const token = await tokenOf(deck)
    expect((await picture(token, hiddenSha)).status).toBe(404)
    expect((await picture(token, unplacedSha)).status).toBe(404)
    const own = await picture(token, sha)
    expect(own.status).toBe(200)
    expect(own.headers["content-type"]).toBe("image/png")
    expect(own.headers["x-robots-tag"]).toBe("noindex, nofollow")
    expect(own.headers["x-content-type-options"]).toBe("nosniff")
    expect((await picture(token, otherSha)).status).toBe(404)
    await link(deck, false)
    expect((await picture(token, sha)).status).toBe(404)
  })

  it("serves no bytes an editor stored under a picture's hash that are not that picture, until the real one is added", async () => {
    const deck = await fourSlides()
    expect((await stack.post(shareRoutes.share.path, { deck, email: editor.email, role: "can-edit" }, owner)).ok).toBe(
      true,
    )
    const real = square(7)
    const planted = square(8)
    const sha256 = createHash("sha256").update(real).digest("hex")
    const signed = await stack.post(deckRoutes.mediaUpload.path, { deck, bytes: real.length, sha256 }, editor)
    stack.store.put(signed.url, planted, signed.headers)
    const placed = await stack.edit(owner, deck, [
      { node: "b:1", prop: "fills", value: [{ kind: "image", asset: sha256, fit: "fill" }] },
    ] as never)
    expect(placed.ok).toBe(true)
    const token = await tokenOf(deck)
    const misnamed = vi.fn()
    Object.assign(stack.store, { misnamed })
    expect((await picture(token, sha256)).status).toBe(404)
    expect(misnamed).toHaveBeenCalledOnce()
    expect(await stack.upload(owner, deck, real)).toBe(sha256)
    const shown = await picture(token, sha256)
    expect(shown.status).toBe(200)
    expect(shown.headers["content-type"]).toBe("image/png")
    expect(misnamed).toHaveBeenCalledOnce()
    Object.assign(stack.store, { misnamed: undefined })
  })

  it("serves the same 404 for a misnamed picture when its count throws or rejects, and counts one fault", async () => {
    const deck = await fourSlides()
    const real = square(5)
    const sha256 = createHash("sha256").update(real).digest("hex")
    const signed = await stack.post(deckRoutes.mediaUpload.path, { deck, bytes: real.length, sha256 }, owner)
    stack.store.put(signed.url, square(6), signed.headers)
    const placed = await stack.edit(owner, deck, [
      { node: "b:1", prop: "fills", value: [{ kind: "image", asset: sha256, fit: "fill" }] },
    ] as never)
    expect(placed.ok).toBe(true)
    const token = await tokenOf(deck)
    const unhandled: unknown[] = []
    const watching = (reason: unknown) => unhandled.push(reason)
    process.on("unhandledRejection", watching)
    const plants = [
      () => {
        throw new Error("planted count fault")
      },
      () => Promise.reject(new Error("planted late rejection")),
    ]
    for (const planted of plants) {
      const misnamed = vi.fn(planted)
      Object.assign(stack.store, { misnamed })
      expect((await picture(token, sha256)).status).toBe(404)
      await new Promise<void>((resolve) => setImmediate(resolve))
      expect(misnamed.mock.calls).toEqual([[], [true]])
    }
    process.off("unhandledRejection", watching)
    Object.assign(stack.store, { misnamed: undefined })
    expect(unhandled).toEqual([])
  })

  it("reads the shown deck once per rev for all its pictures, charges each drawn SVG once, and still refuses hidden, deleted and trashed ones", async () => {
    const deck = await fourSlides()
    const shas: string[] = []
    for (const side of [3, 4, 6]) shas.push(await stack.upload(owner, deck, square(side)))
    const fill = (asset: string) => [{ kind: "image", asset, fit: "fill" }]
    const picturing = (node: string, asset: string) => [
      { node, prop: "type", value: "shape" },
      { node, prop: "parent", value: { id: startIds.slide, at: keys[2] } },
      { node, prop: "fills", value: fill(asset) },
    ]
    const placed = await stack.edit(owner, deck, [
      { node: "b:1", prop: "fills", value: fill(shas[0]!) },
      ...picturing("p:2", shas[1]!),
      ...picturing("p:3", shas[2]!),
    ] as never)
    expect(placed.ok).toBe(true)
    const token = await tokenOf(deck)
    const queries = vi.spyOn(stack.deck, "query")
    const folds = () => queries.mock.calls.filter(([text]) => text === openSql).length
    const served = async () => Promise.all(shas.map(async (sha) => (await picture(token, sha)).status))
    try {
      expect((await watch(token)).status).toBe(200)
      const shown = queries.mock.calls.length
      for (let round = 0; round < 3; round += 1) expect(await served()).toEqual([200, 200, 200])
      expect(folds()).toBe(1)
      expect(queries.mock.calls.length - shown).toBe(9 * 2 + shas.length * 2)
      expect((await stack.edit(owner, deck, [{ node: "p:2", prop: "hidden", value: true }] as never)).ok).toBe(true)
      queries.mockClear()
      for (let round = 0; round < 3; round += 1) expect(await served()).toEqual([200, 404, 200])
      expect(folds()).toBeLessThanOrEqual(3)
      queries.mockClear()
      expect(await served()).toEqual([200, 404, 200])
      expect(folds()).toBe(0)
      expect((await stack.edit(owner, deck, [{ node: "p:3", prop: "parent", value: null }] as never)).ok).toBe(true)
      expect(await served()).toEqual([200, 404, 404])
      expect(await stack.post(deckRoutes.trash.path, { deck }, owner)).toMatchObject({ ok: true })
      expect(await served()).toEqual([404, 404, 404])
    } finally {
      queries.mockRestore()
    }
  })
})
