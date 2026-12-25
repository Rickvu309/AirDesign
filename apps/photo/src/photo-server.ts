import { createHash, timingSafeEqual } from "node:crypto"
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http"

import type { Box, PhotoAsk, PhotoDone, Refusal } from "./photo-wire.ts"

export type PhotoServerOptions = {
  readonly secret: string
  readonly work: (ask: PhotoAsk, signal: AbortSignal) => Promise<PhotoDone>
  readonly write: (line: string) => void
  readonly now?: () => number
  readonly places?: number
  readonly bodyBytes?: number
}

const defaultPlaces = 4
const defaultBodyBytes = 60_000_000
const uploadMs = 30_000

const statusOf: Record<Refusal, number> = { picture: 400, mask: 400, size: 413, subject: 422 }

const wordsOf: Record<Refusal, string> = {
  picture: "The body is not a JPEG or PNG picture that can be read.",
  mask: "The mask is not a PNG of the same size as the image.",
  size: "The picture is too large: its longest side may be 4096 pixels.",
  subject: "No subject was found in the picture.",
}

class Refused extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const digest = (value: string) => createHash("sha256").update(value).digest()

async function bodyOf(req: IncomingMessage, most: number): Promise<Buffer<ArrayBuffer>> {
  const tooLarge = () => new Refused(413, `The body is larger than ${String(most)} bytes.`)
  if (Number(req.headers["content-length"] ?? 0) > most) throw tooLarge()
  const pieces: Buffer[] = []
  let size = 0
  for await (const piece of req.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
    size += piece.length
    if (size > most) throw tooLarge()
    pieces.push(piece)
  }
  return Buffer.concat(pieces)
}

function boxOf(value: string | null): Box | undefined {
  if (value === null) return undefined
  const sides = value.split(",").map((side) => (side.trim() === "" ? Number.NaN : Number(side)))
  const [x, y, w, h] = sides
  const wrong = () => new Refused(400, "box is x,y,w,h in fractions of the picture, from 0 to 1.")
  if (sides.length !== 4 || x === undefined || y === undefined || w === undefined || h === undefined) throw wrong()
  if (!(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.001 && y + h <= 1.001)) throw wrong()
  return { x, y, w, h }
}

async function cutOutAsk(req: IncomingMessage, query: URLSearchParams, most: number): Promise<PhotoAsk> {
  const subject = query.get("subject") ?? "auto"
  if (subject !== "auto" && subject !== "hair" && subject !== "glass")
    throw new Refused(400, "subject is auto, hair or glass.")
  const box = boxOf(query.get("box"))
  return { op: "cut-out", subject, box, image: await bodyOf(req, most) }
}

async function eraseAsk(req: IncomingMessage, most: number): Promise<PhotoAsk> {
  const body = await bodyOf(req, most)
  const wrong = new Refused(400, "The body is a multipart form with the files image and mask.")
  const form = await new Response(body, { headers: { "content-type": req.headers["content-type"] ?? "" } })
    .formData()
    .catch(() => undefined)
  const [image, mask] = [form?.get("image"), form?.get("mask")]
  if (!(image instanceof Blob) || !(mask instanceof Blob)) throw wrong
  return { op: "erase", image: await image.bytes(), mask: await mask.bytes() }
}

export function photoServer(options: PhotoServerOptions): Server {
  const { work, write, now = Date.now, places = defaultPlaces, bodyBytes = defaultBodyBytes } = options
  const expected = digest(options.secret)
  let taken = 0

  const say = (res: ServerResponse, status: number, value: object): void => {
    res.writeHead(status, { "content-type": "application/json" })
    res.req.resume()
    res.end(JSON.stringify(value))
  }

  const askOf = (req: IncomingMessage, url: URL) =>
    url.pathname === "/erase" ? eraseAsk(req, bodyBytes) : cutOutAsk(req, url.searchParams, bodyBytes)

  const served = async (req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> => {
    const left = new AbortController()
    res.once("close", () => left.abort())
    try {
      const done = await work(await askOf(req, url), left.signal)
      if ("refusal" in done) throw new Refused(statusOf[done.refusal], wordsOf[done.refusal])
      if ("failed" in done) {
        if (!left.signal.aborted) write(`${url.pathname} failed: ${done.failed}`)
        throw new Refused(500, "The picture could not be edited.")
      }
      res.writeHead(200, { "content-type": "image/png", "content-length": done.png.byteLength })
      res.end(done.png)
    } catch (error) {
      if (left.signal.aborted) return
      if (error instanceof Refused) say(res, error.status, { error: error.message })
      else say(res, 400, { error: "The body could not be read." })
    }
  }

  const answer = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = URL.parse(req.url ?? "/", "http://photo")
    if (url?.pathname === "/health") return say(res, 200, { ok: true })
    if (url === null || (url.pathname !== "/cut-out" && url.pathname !== "/erase"))
      return say(res, 404, { error: "Not found." })
    const given = req.headers["x-photo-secret"]
    if (!timingSafeEqual(digest(typeof given === "string" ? given : ""), expected))
      return say(res, 401, { error: "Wrong secret." })
    if (req.method !== "POST") return say(res, 405, { error: "Use POST." })
    if (taken >= places) {
      res.setHeader("retry-after", "10")
      return say(res, 429, { error: "Busy. Try again shortly." })
    }
    taken += 1
    const started = now()
    try {
      await served(req, res, url)
    } finally {
      taken -= 1
      const status = res.writableEnded ? String(res.statusCode) : "left"
      write(`${url.pathname} ${status} ${String(now() - started)} ms`)
    }
  }

  return createServer({ requestTimeout: uploadMs }, (req, res) => void answer(req, res))
}
