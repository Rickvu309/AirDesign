import { createHash, timingSafeEqual } from "node:crypto"
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http"

import { type Move, moves } from "./place/moves.ts"
import type { Sun } from "./place/place.ts"
import { type Asked, filmAnswer, TooLarge, type Work } from "./photo-film.ts"
import type { Box, PhotoAsk, Refusal } from "./photo-wire.ts"

export type PhotoServerOptions = {
  readonly secret: string
  readonly work: Work
  readonly write: (line: string) => void
  readonly folder: string
  readonly now?: () => number
  readonly places?: number
  readonly bodyBytes?: number
  readonly filmBytes?: number
  readonly filmPlaces?: number
}

const filmPaths = ["/recording", "/shots"]
const paths = ["/cut-out", "/erase", "/place", "/split", "/words", ...filmPaths]
const defaultPlaces = 4
const defaultFilmPlaces = 2
const defaultBodyBytes = 60_000_000
const defaultFilmBytes = 201_000_000
const uploadMs = 60_000
const [leastMetres, mostMetres] = [0.005, 100]
const onTable = 0.45
const mostWords = 400
const mostLetters = 8_000
const mostShots = 20
const longestFilm = 62

const statusOf: Record<Refusal, number> = { picture: 400, mask: 400, size: 413, subject: 422, film: 415 }

const wordsOf: Record<Refusal, string> = {
  picture: "The body is not a JPEG or PNG picture that can be read.",
  mask: "The mask is not a PNG of the same size as the image.",
  size: "The picture is too large: its longest side may be 4096 pixels.",
  subject: "No subject was found in the picture.",
  film: "The body is not an H.264 recording in an MP4 or MOV file that can be read.",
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

async function formOf(req: IncomingMessage, most: number, wrong: Refused): Promise<FormData> {
  const headers = { "content-type": req.headers["content-type"] ?? "" }
  try {
    return await new Response(await bodyOf(req, most), { headers }).formData()
  } catch (error) {
    throw error instanceof Refused ? error : wrong
  }
}

async function eraseAsk(req: IncomingMessage, most: number): Promise<PhotoAsk> {
  const wrong = new Refused(400, "The body is a multipart form with the files image and mask.")
  const form = await formOf(req, most, wrong)
  const [image, mask] = [form.get("image"), form.get("mask")]
  if (!(image instanceof Blob) || !(mask instanceof Blob)) throw wrong
  return { op: "erase", image: await image.bytes(), mask: await mask.bytes() }
}

const inside = (query: URLSearchParams, name: string, least: number, most: number): number => {
  const value = Number(query.get(name) ?? Number.NaN)
  if (!(value >= least && value <= most))
    throw new Refused(400, `${name} is a number from ${String(least)} to ${String(most)}.`)
  return value
}

function sunOf(raw: string | null): Sun | undefined {
  if (raw === null || raw === "soft") return raw ?? undefined
  const [turn, high, ...rest] = raw.split(",").map((part) => (part.trim() === "" ? Number.NaN : Number(part)))
  if (
    turn === undefined ||
    high === undefined ||
    rest.length > 0 ||
    !(Math.abs(turn) <= 180 && high >= 5 && high <= 85)
  )
    throw new Refused(400, "sun is soft, or a turn from -180 to 180 and a height from 5 to 85.")
  return [turn, high]
}

const isMove = (name: string): name is Move => moves.some((move) => move === name)

async function placeAsk(req: IncomingMessage, query: URLSearchParams, most: number): Promise<PhotoAsk> {
  const size = query.get("size")
  const move = query.get("move") ?? "still"
  if (size !== "true" && size !== "monument") throw new Refused(400, "size is true or monument.")
  if (!isMove(move)) throw new Refused(400, `move is ${moves.join(", ")}.`)
  const metres = (name: string) => inside(query, name, leastMetres, mostMetres)
  const [wide, tall, deep] = [metres("wide"), metres("tall"), metres("deep")]
  const thing = { wide, tall, deep, table: tall < onTable && wide < onTable }
  const ratio = inside(query, "ratio", 0.4, 2.5)
  const sun = sunOf(query.get("sun"))
  return { op: "place", thing, size, move, ratio, sun, image: await bodyOf(req, most) }
}

async function splitAsk(req: IncomingMessage, query: URLSearchParams, most: number): Promise<PhotoAsk> {
  const crop = boxOf(query.get("box"))
  const wrong = new Refused(
    400,
    "The body is a multipart form with the file image, and words once for each line of text.",
  )
  const form = await formOf(req, most, wrong)
  const [image, words] = [form.get("image"), form.getAll("words")]
  if (!(image instanceof Blob) || words.length > mostWords || !words.every((each) => typeof each === "string"))
    throw wrong
  if (words.reduce((sum, line) => sum + line.length, 0) > mostLetters)
    throw new Refused(400, `words holds at most ${String(mostLetters)} letters.`)
  return { op: "split", crop, image: await image.bytes(), words, spare: query.has("spare") }
}

function filmAsked(url: URL): Asked | undefined {
  if (url.pathname === "/recording") return { op: "recording" }
  if (url.pathname !== "/shots") return undefined
  const seconds = (url.searchParams.get("at") ?? "")
    .split(",")
    .map((each) => (each.trim() === "" ? Number.NaN : Number(each)))
  if (seconds.length > mostShots || !seconds.every((each) => each >= 0 && each <= longestFilm))
    throw new Refused(
      400,
      `at is up to ${String(mostShots)} seconds with commas between, from 0 to ${String(longestFilm)}.`,
    )
  return { op: "shots", seconds, widest: inside(url.searchParams, "wide", 16, 3840) }
}

export function photoServer(options: PhotoServerOptions): Server {
  const { work, write, now = Date.now, places = defaultPlaces, bodyBytes = defaultBodyBytes } = options
  const { filmBytes = defaultFilmBytes, filmPlaces = defaultFilmPlaces } = options
  const expected = digest(options.secret)
  const taken = { photos: 0, films: 0 }

  const say = (res: ServerResponse, status: number, value: object): void => {
    res.writeHead(status, { "content-type": "application/json" })
    res.req.resume()
    res.end(JSON.stringify(value))
  }

  const askOf = async (req: IncomingMessage, { pathname, searchParams }: URL): Promise<PhotoAsk> => {
    if (pathname === "/erase") return eraseAsk(req, bodyBytes)
    if (pathname === "/place") return placeAsk(req, searchParams, bodyBytes)
    if (pathname === "/split") return splitAsk(req, searchParams, bodyBytes)
    if (pathname === "/words") return { op: "words", image: await bodyOf(req, bodyBytes) }
    return cutOutAsk(req, searchParams, bodyBytes)
  }

  const served = async (req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> => {
    const left = new AbortController()
    res.once("close", () => left.abort())
    try {
      const film = filmAsked(url)
      const done =
        film === undefined
          ? await work(await askOf(req, url), left.signal)
          : await filmAnswer(req, film, { work, signal: left.signal, most: filmBytes, folder: options.folder })
      if ("film" in done) return say(res, 200, done.film)
      if ("refusal" in done) throw new Refused(statusOf[done.refusal], wordsOf[done.refusal])
      if ("failed" in done) {
        if (!left.signal.aborted) write(`${url.pathname} failed: ${done.failed}`)
        throw new Refused(500, "The picture could not be edited.")
      }
      if ("placed" in done) {
        const { placed } = done
        return say(res, 200, placed.works ? { ...placed, depth: Buffer.from(placed.depth).toString("base64") } : placed)
      }
      if ("split" in done) {
        const { sheets, ...split } = done.split
        return say(res, 200, { ...split, sheets: sheets.map((sheet) => Buffer.from(sheet).toString("base64")) })
      }
      if ("words" in done) return say(res, 200, done)
      if (!("png" in done)) throw new Refused(500, "The picture could not be edited.")
      res.writeHead(200, { "content-type": "image/png", "content-length": done.png.byteLength })
      res.end(done.png)
    } catch (error) {
      if (left.signal.aborted) return
      if (error instanceof Refused) say(res, error.status, { error: error.message })
      else if (error instanceof TooLarge)
        say(res, 413, { error: `The film is larger than ${String(filmBytes)} bytes.` })
      else say(res, 400, { error: "The body could not be read." })
    }
  }

  const answer = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = URL.parse(req.url ?? "/", "http://photo")
    if (url?.pathname === "/health") return say(res, 200, { ok: true })
    if (url === null || !paths.includes(url.pathname)) return say(res, 404, { error: "Not found." })
    const given = req.headers["x-photo-secret"]
    if (!timingSafeEqual(digest(typeof given === "string" ? given : ""), expected))
      return say(res, 401, { error: "Wrong secret." })
    if (req.method !== "POST") return say(res, 405, { error: "Use POST." })
    const [kind, most] = filmPaths.includes(url.pathname)
      ? (["films", filmPlaces] as const)
      : (["photos", places] as const)
    if (taken[kind] >= most) {
      res.setHeader("retry-after", "10")
      return say(res, 429, { error: "Busy. Try again shortly." })
    }
    taken[kind] += 1
    const started = now()
    try {
      await served(req, res, url)
    } finally {
      taken[kind] -= 1
      const status = res.writableEnded ? String(res.statusCode) : "left"
      write(`${url.pathname} ${status} ${String(now() - started)} ms`)
    }
  }

  return createServer({ requestTimeout: uploadMs }, (req, res) => void answer(req, res))
}
