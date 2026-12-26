import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { readFileSync } from "node:fs"

import type { DeckId, StoredPicture } from "@airdesign/catalog"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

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
  async function splitting(answer: object, status = 200) {
    const owner = await stack.person("split")
    const deck = await stack.deckOf(owner)
    const asset = await stack.upload(owner, deck, photo)
    const asked: { readonly url: string; readonly body: string }[] = []
    const site = createServer((req, res) => {
      const pieces: Buffer[] = []
      req.on("data", (piece: Buffer) => pieces.push(piece))
      req.on("end", () => {
        if (req.url !== "/health") asked.push({ url: req.url!, body: Buffer.concat(pieces).toString() })
        res
          .writeHead(req.url === "/health" ? 200 : status, { "content-type": "application/json" })
          .end(JSON.stringify(answer))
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
    const bench = new PhotoBench(photoService({ url, secret: "stand-in" }))
    const visit = { db: stack.deck, email: owner.email, store: stack.store, stores: Number.POSITIVE_INFINITY }
    const ask = { deck: deck as DeckId, asset: asset as StoredPicture, crop: { x: 0, y: 0.5, w: 1, h: 0.5 } }
    const split = (words: readonly string[]) =>
      bench.split(visit, { ...ask, words }, 20_000, (sheet) => made.push(sheet))
    return { split, asked, made, bytesOf }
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
