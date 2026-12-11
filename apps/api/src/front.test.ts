import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { createServer, request, type IncomingHttpHeaders, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"

import { countryHeader, forwardSecretHeader, reloadHeader } from "@airdesign/catalog"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { serveFront, shelf } from "./front.js"
import { routes } from "./server.js"

type Seen = {
  readonly method: string | undefined
  readonly url: string | undefined
  readonly headers: IncomingHttpHeaders
}

const folder = mkdtempSync(path.join(tmpdir(), "front-"))
const web = path.join(folder, "web")
const site = path.join(folder, "site")
const seen: Seen[] = []
let api: Server
let front: Server
let base = ""

function put(file: string, text: string): void {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text)
}

async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  return (server.address() as AddressInfo).port
}

beforeAll(async () => {
  put(path.join(folder, "secret.txt"), "outside the shelf")
  put(path.join(web, "index.html"), "<p>app</p>")
  put(path.join(web, "deck-view.html"), "<p>deck view</p>")
  put(path.join(web, "assets/app-1a2b.js"), "export {}")
  copyFileSync(new URL("../../web/public/_headers", import.meta.url), path.join(web, "_headers"))
  symlinkSync(path.join(folder, "secret.txt"), path.join(web, "assets/linked.txt"))
  put(path.join(site, "sign-in/index.html"), "<p>sign in</p>")
  put(path.join(site, "_astro/page.css"), "p{}")
  api = createServer((req, res) => {
    req.resume()
    req.on("end", () => {
      seen.push({ method: req.method, url: req.url, headers: req.headers })
      res.writeHead(200, { "content-type": "text/plain" }).end("api")
    })
  })
  const apiPort = await listen(api)
  const door = {
    web: shelf(web),
    site: shelf(site),
    apiPaths: new Set(routes.map((route) => route.path)),
    api: { port: apiPort },
  }
  front = createServer((req, res) => serveFront(door, req, res))
  base = `http://127.0.0.1:${String(await listen(front))}`
})

afterAll(async () => {
  front.close()
  api.close()
  rmSync(folder, { recursive: true, force: true })
})

async function get(
  pathname: string,
  init: RequestInit = {},
): Promise<{ status: number; text: string; headers: Headers }> {
  const reply = await fetch(`${base}${pathname}`, init)
  return { status: reply.status, text: await reply.text(), headers: reply.headers }
}

function raw(pathname: string): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const asked = request(`${base}/`, { path: pathname }, (reply) => {
      const chunks: Buffer[] = []
      reply.on("data", (chunk: Buffer) => chunks.push(chunk))
      reply.on("end", () => resolve({ status: reply.statusCode ?? 0, text: Buffer.concat(chunks).toString() }))
    })
    asked.on("error", reject)
    asked.end()
  })
}

describe("the front server of a self-host", () => {
  it("serves the app with the headers production's _headers file sets", async () => {
    const asset = await get("/assets/app-1a2b.js")
    expect(asset.text).toBe("export {}")
    expect(asset.headers.get("content-type")).toBe("text/javascript; charset=utf-8")
    expect(asset.headers.get("cache-control")).toBe("public, max-age=31536000, immutable")
    expect(asset.headers.get("access-control-allow-origin")).toBe("*")
    const consent = await get("/oauth/authorize?client_id=x")
    expect(consent.text).toBe("<p>app</p>")
    expect(consent.headers.get("content-security-policy")).toBe("frame-ancestors 'none'")
    expect(consent.headers.get("x-frame-options")).toBe("DENY")
    const deckView = await get("/deck-view")
    expect(deckView.text).toBe("<p>deck view</p>")
    expect(deckView.headers.get("access-control-allow-origin")).toBe("*")
    const page = await get("/decks/some-deck")
    expect(page.text).toBe("<p>app</p>")
    expect(page.headers.get("cache-control")).toBe("no-cache")
    expect(page.headers.get("x-frame-options")).toBeNull()
    expect(page.headers.get("x-content-type-options")).toBe("nosniff")
  })

  it("never serves a file outside its folder or the _headers file", async () => {
    for (const pathname of [
      "/../secret.txt",
      "/%2e%2e/secret.txt",
      "/..%2fsecret.txt",
      "/assets/..%2f..%2fsecret.txt",
      "/assets/linked.txt",
      "/_headers",
      "/%00",
      "/..%5csecret.txt",
      "/_astro/%2e%2e/%2e%2e/secret.txt",
      "/sign-in/..%2f..%2fsecret.txt",
    ]) {
      const reply = await raw(pathname)
      expect(reply.text, pathname).not.toContain("outside the shelf")
      expect(reply.text, pathname).not.toContain("Content-Security-Policy")
    }
    for (const pathname of ["/sign-in/..%2f..%2fsecret.txt", "/sign-in/nothing", "/_astro/none.css"])
      expect((await raw(pathname)).status, pathname).toBe(404)
  })

  it("answers 404 for a missing hashed file so a page that asked for it knows it is gone", async () => {
    const missing = await get("/assets/editor-gone.js")
    expect(missing.status).toBe(404)
    expect(missing.text).not.toContain("<p>app</p>")
    expect(missing.headers.get("cache-control")).toBe("no-store")
    expect((await get("/s/some-deck")).text).toBe("<p>app</p>")
  })

  it("serves the sign-in pages and their files from the site", async () => {
    expect((await get("/sign-in")).text).toBe("<p>sign in</p>")
    expect((await get("/sign-in/")).text).toBe("<p>sign in</p>")
    expect((await get("/_astro/page.css")).headers.get("content-type")).toBe("text/css; charset=utf-8")
  })

  it("forwards only the paths the API owns and drops headers only production's front may set", async () => {
    seen.length = 0
    const files = await get("/files?key=a", {
      method: "PUT",
      body: "x",
      headers: { [countryHeader]: "US", [forwardSecretHeader]: "guess" },
    })
    expect(files.text).toBe("api")
    expect(files.headers.get(reloadHeader)).toMatch(/^[0-9]+$/)
    expect(seen.at(-1)).toMatchObject({ method: "PUT", url: "/files?key=a" })
    expect(seen.at(-1)?.headers[countryHeader]).toBeUndefined()
    expect(seen.at(-1)?.headers[forwardSecretHeader]).toBeUndefined()
    expect((await get("/mcp", { method: "POST", body: "{}" })).text).toBe("api")
    expect((await get("/health")).text).toBe("api")
    const count = seen.length
    expect((await get("/oauth/authorize")).text).toBe("<p>app</p>")
    expect((await get("/admin", { method: "POST", body: "x" })).status).toBe(405)
    expect((await get("/.well-known/unknown")).status).toBe(404)
    expect(seen.length).toBe(count)
  })
})
