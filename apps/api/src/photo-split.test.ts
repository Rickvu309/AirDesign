import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { readFileSync } from "node:fs"

import type { DeckId, StoredPicture } from "@airdesign/catalog"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { PhotoBench } from "./photo/photo-bench.js"
import { photoService } from "./photo/photo-service.js"
import { type SharingStack, sharingStack } from "./testing/sharing-stack.js"

const haze = readFileSync(new URL("./photo/testing/haze.png", import.meta.url))

let stack: SharingStack
let photo: Buffer
const closers: (() => Promise<unknown>)[] = []

beforeAll(async () => {
  photo = await sharp(haze).resize(600, 400, { fit: "fill" }).jpeg({ quality: 92 }).toBuffer()
  stack = await sharingStack()
})

afterAll(async () => {
  await Promise.all(closers.map((close) => close()))
  await stack.close()
})

describe("a screenshot that is split", () => {
  async function splitting(answer: object, status = 200, words?: Promise<object>) {
    const owner = await stack.person("split")
    const deck = await stack.deckOf(owner)
    const asset = await stack.upload(owner, deck, photo)
    const asked: { readonly url: string; readonly body: string }[] = []
    const site = createServer((req, res) => {
      const pieces: Buffer[] = []
      req.on("data", (piece: Buffer) => pieces.push(piece))
      req.on("end", () => {
        if (req.url !== "/health") asked.push({ url: req.url!, body: Buffer.concat(pieces).toString() })
        const told = (value: object) =>
          res
            .writeHead(req.url === "/health" ? 200 : status, { "content-type": "application/json" })
            .end(JSON.stringify(value))
        if (req.url === "/words" && words !== undefined) void words.then(told)
        else told(answer)
      })
    })
    await new Promise<void>((resolve) => site.listen(0, "127.0.0.1", resolve))
    closers.push(async () => site.close())
    const bytesOf = async (sheet: string) => {
      const { rows } = await stack.admin.query<{ key: string }>(
        "select key from deck.media where deck = $1 and sha256 = $2",
        [deck, sheet],
      )
      return rows[0] === undefined ? undefined : stack.store.objects.get(rows[0].key)
    }
    const made: StoredPicture[] = []
    const url = `http://127.0.0.1:${String((site.address() as AddressInfo).port)}`
    const bench = new PhotoBench(photoService({ url, secret: "stand-in" }), undefined, 0)
    const visit = { db: stack.deck, email: owner.email, store: stack.store, stores: Number.POSITIVE_INFINITY }
    const ask = { deck: deck as DeckId, asset: asset as StoredPicture, crop: { x: 0, y: 0.5, w: 1, h: 0.5 } }
    const split = (words: readonly string[]) =>
      bench.split(visit, { ...ask, words }, 20_000, (sheet) => made.push(sheet))
    const whole = { deck: ask.deck, asset: ask.asset }
    const splitWhole = (given: readonly string[]) =>
      bench.split(visit, { ...whole, words: given }, 20_000, (sheet) => made.push(sheet))
    const screen = (email = owner.email, ms = 20_000) => bench.screen({ ...visit, email }, whole, ms)
    const found = (email = owner.email, ms = 20_000) => bench.found({ ...visit, email }, whole, ms)
    return { split, splitWhole, screen, found, asked, made, bytesOf }
  }

  it("is asked once with its words and its part, and keeps its cut-outs with the deck", async () => {
    const sheet = await sharp(photo).resize(40, 30, { fit: "fill" }).png().toBuffer()
    const icon = { id: 1, parent: 0, kind: "picture", name: "Icon", role: "icon", sheet: 0 }
    const { split, asked, made, bytesOf } = await splitting({
      width: 600,
      height: 200,
      clear: false,
      layers: [icon],
      sheets: [sheet.toString("base64")],
    })
    const first = await split(["Đơn hàng", "Hôm nay"])
    if (!first.ok) throw new Error(first.refusal)
    const [layer] = first.layers
    if (layer?.kind !== "picture") throw new Error("no picture layer")
    expect(first).toMatchObject({ width: 600, height: 200, clear: false })
    expect(made).toEqual([layer.sheet])
    expect(await bytesOf(layer.sheet)).toEqual(sheet)
    expect(await split(["Đơn hàng", "Hôm nay"])).toMatchObject({ layers: [{ sheet: layer.sheet }] })
    expect(made).toHaveLength(1)
    expect(asked.map(({ url }) => url)).toEqual(["/split?box=0,0.5,1,0.5"])
    expect(asked[0]!.body).toContain("Đơn hàng")
    await split(["Đơn hàng"])
    expect(asked).toHaveLength(2)
  }, 60_000)

  const line = (text: string, y: number, h = 20) => ({ text, sure: true, box: { x: 0, y, w: 90, h } })
  const orders = {
    width: 120,
    height: 120,
    words: [line("Kite", 4), line("Orders today", 40, 48), line("New order", 90)],
  }
  const written = (text: string) => ({ id: 1, parent: 0, kind: "words", name: text, text })
  const layers = orders.words.map(({ text }) => written(text))

  it("is named after its headline and split ahead, so the first real split asks for nothing more", async () => {
    const { screen, splitWhole, asked } = await splitting(
      { width: 600, height: 400, clear: false, layers, sheets: [] },
      200,
      Promise.resolve(orders),
    )
    expect(await screen()).toEqual({ ok: true, screen: true, lines: 3, name: "Orders today" })
    const paths = () => asked.map(({ url }) => url)
    await vi.waitFor(() => expect(paths()).toEqual(["/words", "/split?spare=1"]), { timeout: 20_000 })
    await screen()
    expect(await splitWhole(["Kite", "Orders today", "New order"])).toMatchObject({ ok: true, width: 600 })
    expect(paths()).toEqual(["/words", "/split?spare=1"])
    await splitWhole(["Kite", "Orders today", "New orders"])
    expect(paths()).toEqual(["/words", "/split?spare=1", "/split"])
  }, 60_000)

  it("gives the parts found ahead to somebody who can edit the film, and never starts work for them", async () => {
    const { screen, found, asked } = await splitting(
      { width: 600, height: 400, clear: false, layers, sheets: [] },
      200,
      Promise.resolve(orders),
    )
    expect(await found()).toEqual({ ok: false, refusal: "split" })
    expect(asked).toEqual([])
    await screen()
    expect(await found()).toMatchObject({ ok: true, width: 600, layers })
    expect(asked.map(({ url }) => url)).toEqual(["/words", "/split?spare=1"])
    const other = await stack.person("found")
    expect(await found(other.email)).toEqual({ ok: false, refusal: "owner" })
  }, 60_000)

  it("is not split ahead when it holds hardly any words, as a photo does", async () => {
    const { screen, splitWhole, asked } = await splitting(
      { width: 600, height: 400, clear: false, layers, sheets: [] },
      200,
      Promise.resolve({ ...orders, words: [line("Kite", 4)] }),
    )
    expect(await screen()).toEqual({ ok: true, screen: false, lines: 1, name: "Kite" })
    await splitWhole([])
    expect(asked.map(({ url }) => url)).toEqual(["/words", "/split"])
  }, 60_000)

  it("tells its name only to somebody who can edit the film, and stops waiting in time", async () => {
    const { screen, asked } = await splitting({}, 200, new Promise(() => {}))
    const other = await stack.person("screen")
    expect(await screen(other.email)).toEqual({ ok: false, refusal: "owner" })
    expect(asked).toEqual([])
    expect(await screen(undefined, 50)).toEqual({ ok: false, refusal: "waiting" })
  }, 60_000)

  it("tells which cut-outs were kept when a later one is refused, so they are let go", async () => {
    const sheet = await sharp(photo).resize(40, 30, { fit: "fill" }).png().toBuffer()
    const sheets = [sheet, Buffer.alloc(10_000_001)].map((each) => each.toString("base64"))
    const { split, made, bytesOf } = await splitting({ width: 600, height: 200, clear: false, layers: [], sheets })
    expect(await split([])).toMatchObject({ ok: false })
    expect(made).toHaveLength(1)
    expect(await bytesOf(made[0]!)).toEqual(sheet)
  }, 60_000)

  it.each([
    [404, "split"],
    [413, "large"],
  ])(
    "is refused in its own words when the photo service answers %i",
    async (status, refusal) => {
      const { split } = await splitting({}, status)
      expect(await split([])).toEqual({ ok: false, refusal })
    },
    60_000,
  )
})
