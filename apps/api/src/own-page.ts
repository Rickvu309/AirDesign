import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from "node:http"
import { sessionCookieName } from "@airdesign/catalog"

import { sendJson } from "./http-response.js"

type Asked = {
  readonly options: { readonly publicOrigin: string; readonly siteOrigin: string }
  readonly req: IncomingMessage
  readonly res: ServerResponse
  readonly body: () => Promise<unknown>
}

export type RouteCaller = "own-page" | "admin" | "agent" | "oauth-client" | "link-or-token" | "anyone"

const sessionCallers: readonly RouteCaller[] = ["own-page", "admin", "agent"]
const readOnly = ["GET", "HEAD"]
const ownFetches = ["same-origin", "none"]

function fromOwnPage(req: IncomingMessage, origins: readonly string[]): boolean {
  if (readOnly.includes(req.method ?? "")) return true
  const site = req.headers["sec-fetch-site"]
  if (typeof site === "string" && ownFetches.includes(site)) return true
  const origin = req.headers.origin
  if (origin === undefined) return site === undefined
  return origins.includes(origin)
}

export async function ownPage({ options, req, res, body }: Asked): Promise<boolean> {
  if (fromOwnPage(req, [options.publicOrigin, options.siteOrigin])) return true
  await body()
  sendJson(res, 403, { ok: false, refusal: "origin" })
  return false
}

export function sentJson(req: IncomingMessage): boolean {
  return req.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() === "application/json"
}

export async function jsonTyped({ req, res, body }: Asked): Promise<boolean> {
  if (sentJson(req)) return true
  await body()
  sendJson(res, 400, { ok: false, refusal: "field" })
  return false
}

export function keepSessionFor(caller: RouteCaller, headers: IncomingHttpHeaders): void {
  if (sessionCallers.includes(caller) || headers.cookie === undefined) return
  headers.cookie = headers.cookie
    .split(";")
    .filter((part) => part.trim().split("=")[0] !== sessionCookieName)
    .join(";")
}
