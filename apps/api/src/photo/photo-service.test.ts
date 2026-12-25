import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"

import { afterEach, describe, expect, it } from "vitest"

import { photoService } from "./photo-service.js"

type Heard = {
  readonly url: string
  readonly secret: unknown
  readonly type: string
  readonly body: Buffer
}

const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const closers: (() => void)[] = []

async function standIn(answer: (res: ServerResponse, req: IncomingMessage) => void, answerMs = 20_000) {
  const heard: Heard[] = []
  const server = createServer((req, res) => {
    if (req.url === "/health") return void res.end("{}")
    const pieces: Buffer[] = []
    req.on("data", (piece: Buffer) => pieces.push(piece))
    req.on("end", () => {
      heard.push({
        url: req.url!,
        secret: req.headers["x-photo-secret"],
        type: req.headers["content-type"]!,
        body: Buffer.concat(pieces),
      })
      answer(res, req)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  closers.push(() => {
    server.closeAllConnections()
    server.close()
  })
  const url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`
  return { heard, service: photoService({ url, secret: "stand-in" }, { answer: answerMs }) }
}

const pictured = (res: ServerResponse) => void res.writeHead(200, { "content-type": "image/png" }).end(picture)

afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("photoService", () => {
  it("sends the picture with the secret, the subject and its box, and gives back the PNG", async () => {
    const { heard, service } = await standIn(pictured)
    const cut = await service.cutOut(jpeg, { subject: "glass", box: { x: 0.1, y: 0.2, w: 0.5, h: 0.6 } })
    expect(cut).toEqual({ ok: true, bytes: picture })
    const [asked] = heard
    const url = new URL(asked!.url, "http://photo")
    expect([url.pathname, url.searchParams.get("subject"), url.searchParams.get("box")]).toEqual([
      "/cut-out",
      "glass",
      "0.1,0.2,0.5,0.6",
    ])
    expect(asked).toMatchObject({ secret: "stand-in", type: "image/jpeg", body: Buffer.from(jpeg) })
  })

  it("sends the picture and its mask as one form to erase", async () => {
    const { heard, service } = await standIn(pictured)
    expect((await service.erase(jpeg, picture)).ok).toBe(true)
    const [asked] = heard
    const form = await new Response(Uint8Array.from(asked!.body), {
      headers: { "content-type": asked!.type },
    }).formData()
    const sent = async (name: string) => (form.get(name) as unknown as Blob).bytes()
    expect(asked!.url).toBe("/erase")
    expect(await sent("image")).toEqual(jpeg)
    expect(await sent("mask")).toEqual(picture)
  })

  it.each([
    [401, "service"],
    [413, "size"],
    [422, "subject"],
    [429, "busy"],
    [503, "busy"],
    [500, "service"],
  ] as const)("answers %i as %s", async (status, refusal) => {
    const { service } = await standIn((res) => void res.writeHead(status).end("{}"))
    expect(await service.cutOut(jpeg, {})).toEqual({ ok: false, refusal })
  })

  it("does not take an answer that is no PNG, and follows no redirect", async () => {
    const page = await standIn((res) => void res.writeHead(200, { "content-type": "image/png" }).end("<html>"))
    expect(await page.service.cutOut(jpeg, {})).toEqual({ ok: false, refusal: "service" })
    const moved = await standIn((res, req) =>
      req.url === "/other" ? pictured(res) : void res.writeHead(307, { location: "/other" }).end(),
    )
    expect(await moved.service.cutOut(jpeg, {})).toEqual({ ok: false, refusal: "service" })
    expect(moved.heard).toHaveLength(1)
  })

  it("stops waiting for a service that never answers, stalls half way or is not there", async () => {
    const silent = await standIn(() => undefined, 150)
    expect(await silent.service.cutOut(jpeg, {})).toEqual({ ok: false, refusal: "service" })
    const stalled = await standIn((res) => void res.writeHead(200).write(picture), 150)
    expect(await stalled.service.cutOut(jpeg, {})).toEqual({ ok: false, refusal: "service" })
    const gone = photoService({ url: "http://127.0.0.1:1", secret: "stand-in" }, { wake: 0 })
    expect(await gone.cutOut(jpeg, {})).toEqual({ ok: false, refusal: "service" })
  })
  it("sends a picture once, even when the service falls over while it works", async () => {
    const { heard, service } = await standIn((res) => void res.destroy())
    expect(await service.cutOut(jpeg, {})).toEqual({ ok: false, refusal: "service" })
    expect(heard).toHaveLength(1)
  })

  it("waits for a service that was asleep to wake, and then sends the picture once", async () => {
    const port = await new Promise<number>((resolve) => {
      const server = createServer().listen(0, "127.0.0.1", () => {
        const { port } = server.address() as AddressInfo
        server.close(() => resolve(port))
      })
    })
    let heard = 0
    const server = createServer((req, res) => {
      if (req.url === "/health") return void res.end("{}")
      heard += 1
      pictured(res)
    })
    closers.push(() => void server.close())
    const asked = photoService({ url: `http://127.0.0.1:${String(port)}`, secret: "stand-in" }).cutOut(jpeg, {})
    setTimeout(() => server.listen(port, "127.0.0.1"), 700)
    expect(await asked).toEqual({ ok: true, bytes: picture })
    expect(heard).toBe(1)
  })
})
