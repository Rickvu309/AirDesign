import { createHash } from "node:crypto"
import type { IncomingMessage, ServerResponse } from "node:http"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import { limits, mediaSize, mediaTypeOf } from "@airdesign/doom"

import { type FilePermit, FolderOriginalStore, filesPath } from "./platform/folder-original-store.js"
import { filmsFolder, savedAs, type OriginalStore } from "./platform/original-store.js"

type FilesVisit = {
  readonly options: { readonly originals?: OriginalStore | undefined }
  readonly req: IncomingMessage
  readonly res: ServerResponse
  readonly query: URLSearchParams
  readonly body: () => Promise<Buffer | undefined>
}

function answer(res: ServerResponse, status: number, text: string): void {
  res.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }).end(text)
}

function askedRange(range: string | undefined, size: number) {
  const found = /^bytes=(\d{1,15})-(\d{0,15})$/.exec(range ?? "")
  if (found === null) return undefined
  const from = Number(found[1])
  if (found[2] !== "" && Number(found[2]) < from) return undefined
  const to = found[2] === "" ? size - 1 : Math.min(Number(found[2]), size - 1)
  return from <= to ? { from, to } : "past"
}

async function sendFile(store: FolderOriginalStore, permit: FilePermit, { req, res }: FilesVisit): Promise<void> {
  const size = await store.size(permit.key)
  if (size === undefined) {
    answer(res, 404, "This file is gone.")
    return
  }
  const part = askedRange(req.headers.range, size)
  if (part === "past") {
    res.setHeader("content-range", `bytes */${String(size)}`)
    answer(res, 416, "This file ends before the part you asked for.")
    return
  }
  const { from, to } = part ?? { from: 0, to: size - 1 }
  res.writeHead(part === undefined ? 200 : 206, {
    ...savedAs(permit.name),
    ...(part === undefined ? {} : { "content-range": `bytes ${String(from)}-${String(to)}/${String(size)}` }),
    "accept-ranges": "bytes",
    "content-length": String(to - from + 1),
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
  })
  if (size === 0) res.end()
  else await pipeline(store.stream(permit.key, from, to), res).catch(() => res.destroy())
}

class WrongUpload extends Error {}

async function* checkedUpload(req: IncomingMessage, bytes: number, sha256: string | undefined) {
  const digest = createHash("sha256")
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > bytes) throw new WrongUpload()
    digest.update(chunk)
    yield chunk
  }
  if (size !== bytes || digest.digest("hex") !== sha256) throw new WrongUpload()
}

async function takeFilmFile(store: FolderOriginalStore, key: string, bytes: number, { req, res }: FilesVisit) {
  try {
    if (req.headers["if-none-match"] !== "*") throw new WrongUpload()
    const fresh = await store.create(key, Readable.from(checkedUpload(req, bytes, key.split("/").at(-1))))
    if (fresh) answer(res, 200, "")
    else answer(res, 412, "This file is already stored.")
  } catch (error) {
    if (!(error instanceof WrongUpload)) throw error
    req.resume()
    answer(res, 400, "This upload does not match its upload address.")
  }
}

async function serveFiles(visit: FilesVisit): Promise<void> {
  const { options, req, res, query, body } = visit
  const store = options.originals
  const permit = store instanceof FolderOriginalStore ? store.permit(query, req.method ?? "") : undefined
  if (!(store instanceof FolderOriginalStore) || permit === undefined) {
    await body()
    answer(res, 403, "This file address is wrong or has expired.")
    return
  }
  if (permit.bytes === undefined) {
    await sendFile(store, permit, visit)
    return
  }
  if (permit.key.startsWith(filmsFolder)) {
    await takeFilmFile(store, permit.key, permit.bytes, visit)
    return
  }
  const sent = await body()
  if (sent === undefined) {
    answer(res, 413, "This file is larger than its upload address allows.")
    return
  }
  const named = createHash("sha256").update(sent).digest("hex") === permit.key.split("/").at(-1)
  if (req.headers["if-none-match"] !== "*" || sent.byteLength !== permit.bytes || !named) {
    answer(res, 400, "This upload does not match its upload address.")
    return
  }
  const type = mediaTypeOf(sent)
  const size = type === null || type === "image/svg+xml" ? undefined : mediaSize(sent)
  if (type === null || (size !== undefined && (size === null || size.width * size.height > limits.pixels))) {
    answer(res, 415, "This file is not a picture AirDesign can show, or it is over 40 megapixels.")
    return
  }
  if (!(await store.create(permit.key, sent))) {
    answer(res, 412, "This file is already stored.")
    return
  }
  answer(res, 200, "")
}

export const filesRoute = {
  method: "any",
  caller: "link-or-token",
  path: filesPath,
  serve: serveFiles,
  cap: limits.media,
} as const
