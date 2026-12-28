import {
  browserApiPaths,
  countryHeader,
  forwardSecretHeader,
  productVersion,
  reloadHeader,
  reloadStamp,
  visitorAddressHeader,
} from "@airdesign/catalog"
import { fontRoutes } from "@airdesign/fonts"
import { cardOf, sharedDeckIn, withCard } from "./link-card.js"

type Env = {
  API_ORIGIN?: string
  FORWARD_SECRET?: string
  COMMIT?: string
  ASSETS: { fetch(request: Request): Promise<Response> }
}

const wellKnown = "/.well-known/"
const hashed = "/assets/"

function sameText(given: string, expected: string): boolean {
  let differs = given.length ^ expected.length
  for (let at = 0; at < expected.length; at += 1) differs |= (given.charCodeAt(at) || 0) ^ expected.charCodeAt(at)
  return differs === 0
}

type Visit = Request & { cf?: { country?: unknown } }

const keptAtTheEdge = { cf: { cacheEverything: true, cacheTtlByStatus: { "201-599": -1 } } }

const adminHost = "admin."

function adminAddress(url: URL): string {
  const address = new URL(url)
  address.hostname = `studio.${url.hostname.slice(adminHost.length)}`
  address.pathname = url.pathname === "/" ? "/admin" : `/admin${url.pathname}`
  return address.href
}

async function sharedPage(request: Request, url: URL, deck: string, env: Env): Promise<Response> {
  const [asset, card] = await Promise.all([
    env.ASSETS.fetch(request),
    env.API_ORIGIN ? cardOf(deck, env.API_ORIGIN) : undefined,
  ])
  if (card === undefined || asset.status !== 200) return asset
  const headers = new Headers(asset.headers)
  for (const name of ["etag", "content-length", "content-encoding"]) headers.delete(name)
  headers.set("cache-control", "no-store")
  headers.set("x-robots-tag", "noindex, nofollow")
  return new Response(withCard(await asset.text(), card, url), { headers })
}

export default {
  async fetch(request: Visit, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.method === "GET" && url.pathname === "/version") {
      const commit = env.COMMIT !== undefined && env.COMMIT.length > 0 ? env.COMMIT : "unknown"
      return Response.json({ version: productVersion, commit })
    }
    if (!browserApiPaths.includes(url.pathname)) {
      if (url.pathname.startsWith(wellKnown)) return new Response(null, { status: 404 })
      if (url.hostname.startsWith(adminHost))
        return new Response(null, {
          status: 302,
          headers: { location: adminAddress(url), "cache-control": "no-store" },
        })
      const shared = sharedDeckIn(request)
      if (shared !== undefined) return sharedPage(request, url, shared, env)
      const asset = await env.ASSETS.fetch(request)
      const fallback = url.pathname.startsWith(hashed) && asset.headers.get("content-type")?.startsWith("text/html")
      return fallback ? new Response(null, { status: 404, headers: { "cache-control": "no-store" } }) : asset
    }
    if (!env.API_ORIGIN) return new Response(null, { status: 503 })
    const destination = new URL(url.pathname + url.search, env.API_ORIGIN)
    const forwarded = new Request(destination, request)
    const secret =
      typeof env.FORWARD_SECRET === "string" && env.FORWARD_SECRET.length > 0 ? env.FORWARD_SECRET : undefined
    const vouched = secret !== undefined && sameText(request.headers.get(forwardSecretHeader) ?? "", secret)
    const visitor =
      (vouched ? request.headers.get(visitorAddressHeader) : null) ?? request.headers.get("cf-connecting-ip")
    forwarded.headers.delete(countryHeader)
    forwarded.headers.delete(forwardSecretHeader)
    forwarded.headers.delete(visitorAddressHeader)
    if (secret !== undefined) {
      forwarded.headers.set(forwardSecretHeader, secret)
      if (visitor !== null) forwarded.headers.set(visitorAddressHeader, visitor)
    }
    const country = request.cf?.country
    if (typeof country === "string") forwarded.headers.set(countryHeader, country)
    const answer = await fetch(forwarded, {
      redirect: "manual",
      signal: request.signal,
      ...(request.method === "GET" && url.pathname === fontRoutes.file.path ? keptAtTheEdge : {}),
    })
    const stamped = new Response(answer.body, answer)
    stamped.headers.set(reloadHeader, String(reloadStamp))
    return stamped
  },
}
