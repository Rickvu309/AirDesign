import { mkdtempSync, rmSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { filesRoute } from "./files-route.js"
import { FolderOriginalStore } from "./platform/folder-original-store.js"
import { bodyOnce } from "./request-body.js"

const origin = "http://localhost:3000"
const key = "media/0f/deck-1/abc"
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
    const upload = await store.upload(key, 5)
    expect(upload.headers).toEqual({ "content-length": "5", "if-none-match": "*" })
    const put = (body: string, headers: Record<string, string> = { "if-none-match": "*" }) =>
      fetch(moved(upload.url, base), { method: "PUT", headers, body })
    expect((await put("toolong")).status).toBe(400)
    expect((await put("hello", {})).status).toBe(400)
    expect((await put("hello")).status).toBe(200)
    expect((await put("other")).status).toBe(412)
    const download = await fetch(moved((await store.download(key)).url, base))
    expect(download.status).toBe(200)
    expect(download.headers.get("content-disposition")).toBe("attachment")
    expect(download.headers.get("content-type")).toBe("application/octet-stream")
    expect(download.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox")
    expect(await download.text()).toBe("hello")
  })

  it("refuses an address it did not sign, and a missing file", async () => {
    const store = new FolderOriginalStore(folder(), origin)
    const base = await served(store)
    const download = new URL((await store.download(key)).url)
    expect((await fetch(moved(download.href, base))).status).toBe(404)
    download.searchParams.set("key", "media/0f/deck-2/abc")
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
})
