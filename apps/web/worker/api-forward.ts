import {
  browserApiPaths,
  countryHeader,
  forwardSecretHeader,
  productVersion,
  reloadHeader,
  reloadStamp,
} from "@airdesign/catalog"

type Env = {
  API_ORIGIN?: string
  FORWARD_SECRET?: string
  COMMIT?: string
  ASSETS: { fetch(request: Request): Promise<Response> }
}

const wellKnown = "/.well-known/"

type Visit = Request & { cf?: { country?: unknown } }

export default {
  async fetch(request: Visit, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.method === "GET" && url.pathname === "/version") {
      const commit = env.COMMIT !== undefined && env.COMMIT.length > 0 ? env.COMMIT : "unknown"
      return Response.json({ version: productVersion, commit })
    }
    if (!browserApiPaths.includes(url.pathname)) {
      return url.pathname.startsWith(wellKnown) ? new Response(null, { status: 404 }) : env.ASSETS.fetch(request)
    }
    if (!env.API_ORIGIN) return new Response(null, { status: 503 })
    const destination = new URL(url.pathname + url.search, env.API_ORIGIN)
    const forwarded = new Request(destination, request)
    forwarded.headers.delete(countryHeader)
    forwarded.headers.delete(forwardSecretHeader)
    if (typeof env.FORWARD_SECRET === "string" && env.FORWARD_SECRET.length > 0) {
      forwarded.headers.set(forwardSecretHeader, env.FORWARD_SECRET)
    }
    const country = request.cf?.country
    if (typeof country === "string") forwarded.headers.set(countryHeader, country)
    const answer = await fetch(forwarded, { redirect: "manual", signal: request.signal })
    const stamped = new Response(answer.body, answer)
    stamped.headers.set(reloadHeader, String(reloadStamp))
    return stamped
  },
}
