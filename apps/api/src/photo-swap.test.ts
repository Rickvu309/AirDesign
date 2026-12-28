import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { readFileSync } from "node:fs"

import { deckRoutes } from "@airdesign/catalog"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { photoService } from "./photo/photo-service.js"
import { type Answer, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

const haze = readFileSync(new URL("./photo/testing/haze.png", import.meta.url))
const customers = ["Halden", "Ofra", "Lune", "Moss", "Tin"]

let stack: SharingStack
let service: Server
const closers: (() => Promise<unknown>)[] = []

const page = {
  id: 0,
  parent: -1,
  kind: "shape",
  name: "Page",
  role: "box",
  box: { x: 0, y: 0, w: 600, h: 400 },
  radius: [0, 0, 0, 0],
  fill: { kind: "flat", rgb: [250, 250, 250] },
  edge: null,
  shade: null,
}
const line = (text: string, at: number) => ({
  id: at + 1,
  parent: 0,
  kind: "words",
  name: text,
  text,
  family: "Inter",
  weight: 500,
  size: 20,
  tracking: 0,
  pitch: 24,
  ascent: 0.97,
  descent: 0.24,
  baseline: 50 + at * 40,
  color: [20, 20, 20],
  box: { x: 40, y: 34 + at * 40, w: 100, h: 16 },
})
const screenOf = (words: readonly string[]) => {
  const layers = [page, ...words.map(line)]
  return { width: 600, height: 400, clear: false, sheets: [], layers }
}

const pictures = new Map<number, readonly string[]>([
  [600, customers],
  [601, ["Halden Bikes", ...customers.slice(1)]],
  [602, ["Name", "Password", "Theme", "Sound", "Language"]],
])
const pictureOf = (width: number) => sharp(haze).resize(width, 400, { fit: "fill" }).png().toBuffer()

beforeAll(async () => {
  service = createServer((req, res) => {
    if (req.url === "/health") return void res.end("{}")
    const pieces: Buffer[] = []
    req.on("data", (piece: Buffer) => pieces.push(piece))
    req.on("end", () => {
      const body = Buffer.concat(pieces)
      const width = body.readUInt32BE(body.indexOf("IHDR") + 4)
      res
        .writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify(screenOf(pictures.get(width) ?? [])))
    })
  })
  await new Promise<void>((resolve) => service.listen(0, "127.0.0.1", resolve))
  const url = `http://127.0.0.1:${String((service.address() as AddressInfo).port)}`
  stack = await sharingStack({ photoService: photoService({ url, secret: "stand-in" }) })
})

afterAll(async () => {
  await Promise.all(closers.map((close) => close()))
  await stack.close()
  service.close()
})

async function split() {
  const owner = await stack.person("swap")
  const deck = await stack.deckOf(owner)
  const [old, fresh, other] = await Promise.all(
    [600, 601, 602].map(async (width) => stack.upload(owner, deck, await pictureOf(width))),
  )
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  const requestInit = { headers: { cookie: owner.cookie } }
  await client.connect(new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), { requestInit }))
  closers.push(() => client.close())
  const script = `const slide = get().slides[0]
    split({ target: insert({ parent: slide, kind: "picture", name: "Bills", fill: { image: "${old}" }, box: { x: 0, y: 0, w: 1200, h: 800 } }) })`
  const answer = (await client.callTool({ name: "airdesign_execute", arguments: { deck, script } }))
    .structuredContent as Answer
  const node = answer.result.id as string
  const swap = (sha256: string | undefined, who = owner, at = node) =>
    stack.post(deckRoutes.photoSwap.path, { deck, sha256, node: at }, who)
  return { owner, deck, fresh, other, node, swap }
}

describe("a new screenshot dropped on an old one", () => {
  it("answers with the writes that change what changed, and leaves the deck to the tab", async () => {
    const { swap, fresh, node } = await split()
    const { writes, ...told } = await swap(fresh)
    expect(told).toEqual({
      ok: true,
      whole: false,
      changed: 1,
      unsure: 0,
      added: [],
      gone: [],
      kept: [],
      lost: [],
      out: [],
      check: [],
    })
    const said = writes.filter(({ prop }: Answer) => prop === "text")
    expect(said).toMatchObject([{ value: { chars: "Halden Bikes" } }])
    expect(await swap(fresh, undefined, said[0].node)).toMatchObject({ ok: true, changed: 1 })
    expect(await swap(fresh, undefined, node)).toMatchObject({ ok: true, changed: 1 })
  }, 60_000)

  it("says so when it is another page of the app, or the layer is gone", async () => {
    const { swap, other, fresh } = await split()
    expect(await swap(other)).toEqual({ ok: false, refusal: "other" })
    expect(await swap(fresh, undefined, "gone:1")).toEqual({ ok: false, refusal: "dead" })
  }, 60_000)

  it("answers only people who can edit the deck", async () => {
    const { swap, fresh, deck } = await split()
    const stranger = await stack.person("stranger")
    expect(await swap(fresh, stranger)).toEqual({ ok: false, refusal: "owner" })
    const parts = await stack.post(deckRoutes.photoParts.path, { deck, sha256: fresh }, stranger)
    expect(parts).toEqual({ ok: false, refusal: "owner" })
  }, 60_000)

  it("says the parts of a screenshot are not there when nobody looked at it ahead", async () => {
    const { deck, owner } = await split()
    const unseen = await stack.upload(owner, deck, await pictureOf(603))
    const parts = await stack.post(deckRoutes.photoParts.path, { deck, sha256: unseen }, owner)
    expect(parts).toEqual({ ok: false, refusal: "service" })
  }, 60_000)
})
