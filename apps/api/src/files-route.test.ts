import { createHash } from "node:crypto"
import { mkdtempSync, readdirSync, rmSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { filesRoute } from "./files-route.js"
import { FolderOriginalStore } from "./platform/folder-original-store.js"
import { bodyOnce } from "./request-body.js"

const origin = "http://localhost:3000"
const named = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex")
const keyOf = (bytes: string | Buffer) => `media/0f/deck-1/${named(bytes)}`
const picture = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'
const key = keyOf(picture)

function pngHeader(width: number, height: number): Buffer {
  const header = Buffer.alloc(33)
  header.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  header.writeUInt32BE(width, 16)
  header.writeUInt32BE(height, 20)
  header[24] = 8
  header[25] = 6
  return header
}
const folders: string[] = []
const servers: Server[] = []

function folder(): string {
  const made = mkdtempSync(path.join(tmpdir(), "files-route-"))
  folders.push(made)
  return made
}

afterEach(() => {
  for (const each of folders.splice(0)) rmSync(each, { recursive: true, force: true })
  for (const each of servers.splice(0)) each.close()
})

async function served(store: FolderOriginalStore): Promise<string> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", origin)
    void filesRoute.serve({
      options: { originals: store },
      req,
      res,
      query: url.searchParams,
      body: bodyOnce(req, filesRoute.cap),
    })
  })
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (address === null || typeof address === "string") throw new Error("address")
  return `http://127.0.0.1:${String(address.port)}`
}

function moved(url: string, base: string): string {
  const parsed = new URL(url)
  return `${base}${parsed.pathname}${parsed.search}`
}

describe("the /files route", () => {
  it("stores an upload once at its signed size and serves it back as a download", async () => {
    const store = new FolderOriginalStore(folder(), origin)
    const base = await served(store)
    const upload = await store.upload(key, picture.length)
    expect(upload.headers).toEqual({ "content-length": String(picture.length), "if-none-match": "*" })
    const put = (body: string, headers: Record<string, string> = { "if-none-match": "*" }) =>
      fetch(moved(upload.url, base), { method: "PUT", headers, body })
    expect((await put(`${picture} `)).status).toBe(400)
    expect((await put(picture, {})).status).toBe(400)
    expect((await put(picture)).status).toBe(200)
    expect((await put(picture)).status).toBe(412)
    const download = await fetch(moved((await store.download(key)).url, base))
    expect(download.status).toBe(200)
    expect(download.headers.get("content-disposition")).toBe("attachment")
    expect(download.headers.get("content-type")).toBe("application/octet-stream")
    expect(download.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox")
    expect(await download.text()).toBe(picture)
  })

  it("saves a named download under that name, however hostile, and only as it was signed", async () => {
    const store = new FolderOriginalStore(folder(), origin)
    const base = await served(store)
    await store.write("exports/one.pdf", Buffer.from("%PDF-"))
    const name = `a"; filename=evil.html\\ 100% l'été (Q3).pdf`
    const address = new URL(moved((await store.download("exports/one.pdf", name)).url, base))
    const download = await fetch(address)
    expect(download.status).toBe(200)
    expect(download.headers.get("content-type")).toBe("application/octet-stream")
    const disposition = download.headers.get("content-disposition") ?? ""
    expect(disposition).toBe(
      "attachment; filename=\"a_; filename=evil.html_ 100_ l'_t_ (Q3).pdf\"; filename*=UTF-8''a%22%3B%20filename%3Devil.html%5C%20100%25%20l%27%C3%A9t%C3%A9%20%28Q3%29.pdf",
    )
    expect(decodeURIComponent(disposition.split("UTF-8''")[1] ?? "")).toBe(name)
    address.searchParams.set("name", "other.pdf")
    expect((await fetch(address)).status).toBe(403)
    address.searchParams.delete("name")
    expect((await fetch(address)).status).toBe(403)
  })

  it("refuses a file that is not a picture, or one whose header declares more than forty megapixels", async () => {
    const store = new FolderOriginalStore(folder(), origin)
    const base = await served(store)
    const put = async (body: Buffer) =>
      fetch(moved((await store.upload(keyOf(body), body.length)).url, base), {
        method: "PUT",
        headers: { "if-none-match": "*" },
        body: new Uint8Array(body),
      })
    expect((await put(Buffer.from("hello"))).status).toBe(415)
    expect((await put(pngHeader(30_000, 30_000))).status).toBe(415)
    expect(await store.read(keyOf(pngHeader(30_000, 30_000)))).toBeUndefined()
    expect((await put(pngHeader(6_000, 4_000))).status).toBe(200)
  })

  it("refuses bytes that are not the picture its address names, so no one stores other bytes under its hash", async () => {
    const store = new FolderOriginalStore(folder(), origin)
    const base = await served(store)
    const upload = await store.upload(key, picture.length)
    const put = (body: string) =>
      fetch(moved(upload.url, base), { method: "PUT", headers: { "if-none-match": "*" }, body })
    expect((await put(picture.replace("1", "2"))).status).toBe(400)
    expect(await store.read(key)).toBeUndefined()
    expect((await put(picture)).status).toBe(200)
  })

  it("takes a film's file of any kind past the picture limit, whole and under its own name, and serves any part of it", async () => {
    const root = folder()
    const store = new FolderOriginalStore(root, origin)
    const base = await served(store)
    const film = Buffer.alloc(filesRoute.cap + 1_000, "sound")
    const filmKey = `films/0f/deck-1/${named(film)}`
    const upload = await store.upload(filmKey, film.length)
    const put = (body: Buffer) =>
      fetch(moved(upload.url, base), { method: "PUT", headers: { "if-none-match": "*" }, body: new Uint8Array(body) })
    expect((await put(film.subarray(1))).status).toBe(400)
    expect((await put(Buffer.alloc(film.length, "other"))).status).toBe(400)
    expect(readdirSync(path.join(root, "films/0f/deck-1"))).toEqual([])
    expect((await put(film)).status).toBe(200)
    expect((await put(film)).status).toBe(412)
    const address = moved((await store.download(filmKey)).url, base)
    const part = async (range: string) => {
      const answer = await fetch(address, { headers: { range } })
      return [answer.status, answer.headers.get("content-range"), await answer.text()]
    }
    const size = String(film.length)
    expect(await part("bytes=5-9")).toEqual([206, `bytes 5-9/${size}`, "sound"])
    expect(await part(`bytes=${String(film.length - 5)}-`)).toEqual([
      206,
      `bytes ${String(film.length - 5)}-${String(film.length - 1)}/${size}`,
      "sound",
    ])
    expect((await part("bytes=5-2")).slice(0, 2)).toEqual([200, null])
    expect((await part(`bytes=${size}-`)).slice(0, 2)).toEqual([416, `bytes */${size}`])
    expect(Buffer.from(await (await fetch(address)).arrayBuffer()).equals(film)).toBe(true)
    expect(Buffer.from(await store.part(filmKey, 5, 5)).toString()).toBe("sound")
  })

  it("refuses an address it did not sign, and a missing file", async () => {
    const store = new FolderOriginalStore(folder(), origin)
    const base = await served(store)
    const download = new URL((await store.download(key)).url)
    expect((await fetch(moved(download.href, base))).status).toBe(404)
    download.searchParams.set("key", `media/0f/deck-2/${named("hello")}`)
    expect((await fetch(moved(download.href, base))).status).toBe(403)
    expect((await fetch(`${base}/files`)).status).toBe(403)
  })

  it("answers nothing when files live in a bucket", async () => {
    const store = new FolderOriginalStore(folder(), origin)
    const server = createServer((req, res) => {
      void filesRoute.serve({
        options: {},
        req,
        res,
        query: new URL(req.url ?? "/", origin).searchParams,
        body: bodyOnce(req, filesRoute.cap),
      })
    })
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    const address = server.address()
    if (address === null || typeof address === "string") throw new Error("address")
    const url = moved((await store.download(key)).url, `http://127.0.0.1:${String(address.port)}`)
    expect((await fetch(url)).status).toBe(403)
  })

  it("serves a stored file only as a file to save, whatever type it was sent with or a download address asks for", async () => {
    const store = new FolderOriginalStore(folder(), origin)
    const base = await served(store)
    const upload = await store.upload(key, picture.length)
    const put = await fetch(moved(upload.url, base), {
      method: "PUT",
      headers: { "if-none-match": "*", "content-type": "text/html" },
      body: picture,
    })
    expect(put.status).toBe(200)
    const address = new URL(moved((await store.download(key)).url, base))
    address.searchParams.set("response-content-type", "image/svg+xml")
    address.searchParams.set("response-content-disposition", "inline")
    const download = await fetch(address)
    expect(download.status).toBe(200)
    expect(download.headers.get("content-type")).toBe("application/octet-stream")
    expect(download.headers.get("content-disposition")).toBe("attachment")
    expect(download.headers.get("x-content-type-options")).toBe("nosniff")
    address.searchParams.set("key", `${key}.svg`)
    expect((await fetch(address)).status).toBe(403)
  })
})
