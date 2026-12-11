import {
  countryHeader,
  forwardSecretHeader,
  frontRoute,
  productVersion,
  signInPaths,
  signOutPaths,
  visitorAddressHeader,
  waitlistPaths,
} from "@airdesign/catalog"
import { signedInDestination } from "../src/access/app-destination.ts"

type Env = {
  API_ORIGIN?: string
  APP_ORIGIN?: string
  COMMIT?: string
  FORWARD_SECRET?: string
  ASSETS: { fetch(request: Request): Promise<Response> }
}

export const signInPagePaths = ["/sign-in", "/sign-in/"]

export const forwardedPaths = [...signInPaths, ...signOutPaths, ...waitlistPaths, frontRoute.path]

export default {
  fetch(request: Request, env: Env): Promise<Response> | Response {
    const url = new URL(request.url)
    if (request.method === "GET" && url.pathname === "/version") {
      const commit = env.COMMIT !== undefined && env.COMMIT.length > 0 ? env.COMMIT : "unknown"
      return Response.json({ version: productVersion, commit })
    }
    if (signInPagePaths.includes(url.pathname)) {
      const destination = signedInDestination(request.headers.get("cookie") ?? "", env.APP_ORIGIN, url.search)
      if (destination === null) return env.ASSETS.fetch(request)
      return new Response(null, {
        status: 302,
        headers: { location: destination, "cache-control": "private, no-store" },
      })
    }
    if (!forwardedPaths.includes(url.pathname)) return new Response("Not found", { status: 404 })
    if (!env.API_ORIGIN) return new Response(null, { status: 503 })
    const destination = new URL(url.pathname + url.search, env.API_ORIGIN)
    const forwarded = new Request(destination, request)
    for (const name of [countryHeader, forwardSecretHeader, visitorAddressHeader]) forwarded.headers.delete(name)
    const visitor = request.headers.get("cf-connecting-ip")
    if (env.FORWARD_SECRET !== undefined && env.FORWARD_SECRET.length > 0) {
      forwarded.headers.set(forwardSecretHeader, env.FORWARD_SECRET)
      if (visitor !== null) forwarded.headers.set(visitorAddressHeader, visitor)
    }
    return fetch(forwarded, { redirect: "manual" })
  },
}
