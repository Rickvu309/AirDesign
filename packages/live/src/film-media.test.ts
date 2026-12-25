import { deckRoutes } from "@airdesign/catalog"
import { movieFile, wavFile } from "@airdesign/doom/testing"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { signInAs } from "./browser-fixtures.js"
import { bringFilmFiles, placeFilmFile } from "./index.js"
import { hex, owned } from "./part.js"

const sound = wavFile({ seconds: 1 })
const sha256 = hex(await crypto.subtle.digest("SHA-256", owned(sound)))
const file = { kind: "sound", type: "audio/wav", seconds: 1 }
const signed = {
  ok: true,
  url: "https://bucket.test/put",
  expires: "2026-12-26T00:00:00Z",
  headers: { "content-length": String(sound.length), "if-none-match": "*" },
}
const blobOf = (bytes: Uint8Array) => new Blob([owned(bytes)])

beforeEach(() => signInAs("a".repeat(32)))
afterEach(() => vi.unstubAllGlobals())

function serve({ upload = signed as object, status = 200, hangs = false } = {}) {
  const seen: unknown[] = []
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    seen.push([path, JSON.parse(String(init?.body))])
    return Response.json(path === deckRoutes.filmUpload.path ? upload : { ok: true, file })
  })
  vi.stubGlobal(
    "XMLHttpRequest",
    class {
      readonly upload: { onprogress?: (event: { readonly loaded: number }) => void } = {}
      readonly headers: Record<string, string> = {}
      status = 0
      onload?: () => void
      onabort?: () => void
      private url = ""
      open(method: string, url: string) {
        this.url = `${method} ${url}`
      }
      setRequestHeader(name: string, value: string) {
        this.headers[name] = value
      }
      send(body: Blob) {
        seen.push([this.url, this.headers, body.size])
        this.upload.onprogress?.({ loaded: body.size / 2 })
        if (hangs) return
        this.status = status
        this.onload?.()
      }
      abort() {
        this.onabort?.()
      }
    },
  )
  return seen
}

const place = (bytes: Uint8Array, signal = new AbortController().signal, sent?: (share: number) => void) =>
  placeFilmFile("film", blobOf(bytes), signal, sent)

it("asks, sends the bytes, tells how far it is, and asks the server to keep the file", async () => {
  const seen = serve()
  const shares: number[] = []
  expect(await place(sound, undefined, (share) => shares.push(share))).toEqual({ ok: true, sha256, file })
  expect(seen).toEqual([
    [deckRoutes.filmUpload.path, { deck: "film", bytes: sound.length, sha256 }],
    ["PUT https://bucket.test/put", { "if-none-match": "*" }, sound.length],
    [deckRoutes.filmKeep.path, { deck: "film", sha256 }],
  ])
  expect(shares).toEqual([0.5])
})

it("sends no bytes for a file the film already holds, and still asks to keep one already stored", async () => {
  const held = serve({ upload: { ok: true, file } })
  expect(await place(sound)).toEqual({ ok: true, sha256, file })
  expect(held).toHaveLength(1)
  serve({ status: 412 })
  expect(await place(sound)).toMatchObject({ ok: true })
})

it("refuses a file no film can play before it asks the server", async () => {
  const seen = serve()
  expect(await place(movieFile([{ role: "vide", codec: "hvc1", seconds: 4 }]))).toEqual({ ok: false, refusal: "codec" })
  expect(seen).toEqual([])
})

it("passes on what the server refuses, and calls a lost upload offline", async () => {
  serve({ upload: { ok: false, refusal: "limit" } })
  expect(await place(sound)).toEqual({ ok: false, refusal: "limit" })
  serve({ status: 503 })
  expect(await place(sound)).toEqual({ ok: false, refusal: "offline" })
})

it("stops sending when the person stops it", async () => {
  const seen = serve({ hangs: true })
  const stop = new AbortController()
  expect(await place(sound, stop.signal, () => queueMicrotask(() => stop.abort()))).toEqual({
    ok: false,
    refusal: "offline",
  })
  expect(seen).toHaveLength(2)
})

it("asks for the files a pasted shot needs, and says when they could not come", async () => {
  const other = "b".repeat(64)
  const seen: unknown[] = []
  const answering = (answer: () => Response) =>
    vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
      seen.push([path, JSON.parse(String(init?.body))])
      return answer()
    })
  answering(() => Response.json({ ok: true, files: [sha256] }))
  expect(await bringFilmFiles("into", "from", [])).toEqual({ files: new Set(), refused: false })
  expect(seen).toEqual([])
  expect(await bringFilmFiles("into", "from", [sha256, other])).toEqual({ files: new Set([sha256]), refused: false })
  expect(seen).toEqual([[deckRoutes.filmBring.path, { deck: "into", from: "from", sha256s: [sha256, other] }]])
  for (const answer of [
    () => Response.json({ ok: false, refusal: "limit" }),
    () => new Response("", { status: 500 }),
  ]) {
    answering(answer)
    expect(await bringFilmFiles("into", "from", [sha256])).toEqual({ files: new Set(), refused: true })
  }
})
