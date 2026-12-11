import { createReadStream, existsSync, readFileSync, realpathSync, statSync } from "node:fs"
import { request, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from "node:http"
import path from "node:path"

import {
  countryHeader,
  forwardSecretHeader,
  oauthAuthorizePath,
  reloadHeader,
  reloadStamp,
  visitorAddressHeader,
} from "@airdesign/catalog"

const types: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".map": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".wasm": "application/wasm",
  ".glb": "model/gltf-binary",
}

const hidden = new Set(["_headers", "_redirects", "_routes.json"])

type HeaderRule = { readonly pattern: string; readonly headers: readonly (readonly [string, string])[] }

export function headerRules(text: string): readonly HeaderRule[] {
  const rules: { pattern: string; headers: (readonly [string, string])[] }[] = []
  for (const line of text.split("\n")) {
    if (line.trim().length === 0 || line.trimStart().startsWith("#")) continue
    if (!/^\s/.test(line)) {
      rules.push({ pattern: line.trim(), headers: [] })
      continue
    }
    const colon = line.indexOf(":")
    const rule = rules.at(-1)
    if (rule === undefined || colon < 0) continue
    rule.headers.push([line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()])
  }
  return rules
}

function matches(pattern: string, pathname: string): boolean {
  return pattern.endsWith("*") ? pathname.startsWith(pattern.slice(0, -1)) : pattern === pathname
}

function headersFor(rules: readonly HeaderRule[], pathname: string): Record<string, string> {
  const found: Record<string, string> = {}
  for (const rule of rules)
    if (matches(rule.pattern, pathname)) for (const [name, value] of rule.headers) found[name] = value
  return found
}

function decoded(pathname: string): string | undefined {
  try {
    const text = decodeURIComponent(pathname)
    return text.includes("\0") || text.includes("\\") ? undefined : text
  } catch {
    return undefined
  }
}

function isFile(file: string): boolean {
  return existsSync(file) && statSync(file).isFile()
}

export function distFile(dist: string, pathname: string): string | undefined {
  const text = decoded(pathname)
  if (text === undefined) return undefined
  const root = realpathSync(dist)
  const wanted = path.resolve(root, `.${path.posix.normalize(`/${text}`)}`)
  if (wanted !== root && !wanted.startsWith(`${root}${path.sep}`)) return undefined
  if (hidden.has(path.basename(wanted))) return undefined
  for (const each of [wanted, `${wanted}.html`, path.join(wanted, "index.html")]) {
    if (!isFile(each)) continue
    const real = realpathSync(each)
    return real.startsWith(`${root}${path.sep}`) ? real : undefined
  }
  return undefined
}

export type Shelf = {
  readonly dist: string
  readonly rules: readonly HeaderRule[]
  readonly text?: ((text: string) => string) | undefined
}

export function shelf(dist: string, text?: (text: string) => string): Shelf {
  const file = path.join(dist, "_headers")
  return { dist, rules: existsSync(file) ? headerRules(readFileSync(file, "utf8")) : [], text }
}

function answer(res: ServerResponse, status: number, text: string): void {
  res.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }).end(text)
}

export function serveShelf(
  from: Shelf,
  pathname: string,
  req: IncomingMessage,
  res: ServerResponse,
  fallback?: string,
): void {
  if (req.method !== "GET" && req.method !== "HEAD") {
    answer(res, 405, "Method not allowed")
    return
  }
  const found = distFile(from.dist, pathname)
  const file = found ?? (fallback === undefined ? undefined : distFile(from.dist, fallback))
  if (file === undefined) {
    answer(res, 404, "Not found")
    return
  }
  const type = types[path.extname(file)] ?? "application/octet-stream"
  const headers = {
    "content-type": type,
    "x-content-type-options": "nosniff",
    "cache-control":
      found === undefined || type.startsWith("text/html") ? "no-cache" : "public, max-age=0, must-revalidate",
    ...headersFor(from.rules, pathname),
  }
  const rewrite = from.text
  if (rewrite !== undefined && (type.startsWith("text/") || type === "image/svg+xml")) {
    const body = Buffer.from(rewrite(readFileSync(file, "utf8")))
    res.writeHead(200, { ...headers, "content-length": String(body.byteLength) })
    res.end(req.method === "HEAD" ? undefined : body)
    return
  }
  res.writeHead(200, { ...headers, "content-length": String(statSync(file).size) })
  if (req.method === "HEAD") {
    res.end()
    return
  }
  const stream = createReadStream(file)
  stream.on("error", () => res.destroy())
  stream.pipe(res)
}

export type ApiDoor = {
  readonly port: number
  readonly host?: string
  readonly headers?: (req: IncomingMessage) => IncomingHttpHeaders
  readonly location?: (location: string) => string
}

export function forwardToApi(door: ApiDoor, req: IncomingMessage, res: ServerResponse): void {
  const headers: IncomingHttpHeaders = { ...req.headers }
  delete headers[countryHeader]
  delete headers[forwardSecretHeader]
  delete headers[visitorAddressHeader]
  const outgoing = request(
    {
      host: door.host ?? "127.0.0.1",
      port: door.port,
      method: req.method,
      path: req.url,
      headers: { ...headers, ...door.headers?.(req) },
    },
    (reply) => {
      const location = reply.headers.location
      const moved = location === undefined || door.location === undefined ? location : door.location(location)
      res.writeHead(reply.statusCode ?? 502, {
        ...reply.headers,
        ...(moved === undefined ? {} : { location: moved }),
        [reloadHeader]: String(reloadStamp),
      })
      reply.pipe(res)
    },
  )
  outgoing.on("error", () => {
    if (res.headersSent) res.destroy()
    else answer(res, 502, "The server is starting or has stopped.")
  })
  res.once("close", () => {
    if (!res.writableEnded) outgoing.destroy()
  })
  req.pipe(outgoing)
}

export type Front = {
  readonly web: Shelf
  readonly site: Shelf
  readonly apiPaths: ReadonlySet<string>
  readonly api: ApiDoor
}

export function isApiRequest(apiPaths: ReadonlySet<string>, method: string | undefined, pathname: string): boolean {
  return apiPaths.has(pathname) && !(method === "GET" && pathname === oauthAuthorizePath)
}

export function sitePath(pathname: string): boolean {
  return pathname === "/sign-in" || pathname.startsWith("/sign-in/") || pathname.startsWith("/_astro/")
}

function pathOf(url: string | undefined): string | undefined {
  try {
    return new URL(url ?? "/", "http://front").pathname
  } catch {
    return undefined
  }
}

export function serveFront(front: Front, req: IncomingMessage, res: ServerResponse): void {
  const pathname = pathOf(req.url)
  if (pathname === undefined) answer(res, 400, "Bad request")
  else if (isApiRequest(front.apiPaths, req.method, pathname)) forwardToApi(front.api, req, res)
  else if (pathname.startsWith("/.well-known/")) answer(res, 404, "Not found")
  else if (sitePath(pathname)) serveShelf(front.site, pathname, req, res)
  else serveShelf(front.web, pathname, req, res, pathname.startsWith("/assets/") ? undefined : "/index.html")
}
