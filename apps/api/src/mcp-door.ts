import type { IncomingMessage, ServerResponse } from "node:http"
import { installPagePath, readHost } from "@airdesign/catalog"
import { redirect, sendJson } from "./http-response.js"
import { parsedJson } from "./parsed-json.js"

const unservedMethod = "This address does not answer that method."
const unreadHost = "The request host could not be read."
const mcpMethods = ["GET", "HEAD", "POST", "DELETE"]

type Asked = {
  readonly req: IncomingMessage
  readonly res: ServerResponse
  readonly body: () => Promise<unknown>
  readonly options: { readonly siteOrigin: string; readonly publicOrigin: string }
}

function opensInstallPage(req: IncomingMessage): boolean {
  const accept = (req.headers.accept ?? "").toLowerCase()
  return (
    req.method === "GET" &&
    req.headers.authorization === undefined &&
    accept.includes("text/html") &&
    !accept.includes("text/event-stream")
  )
}

export async function answeredAtMcpDoor({ req, res, body, options }: Asked): Promise<boolean> {
  if (!mcpMethods.includes(req.method ?? "")) {
    await body()
    res.setHeader("allow", mcpMethods.join(", "))
    sendJson(res, 405, { ok: false, refusal: unservedMethod })
    return true
  }
  if (readHost(req.headers.host) === undefined) {
    await body()
    sendJson(res, 400, { ok: false, refusal: unreadHost })
    return true
  }
  if (!opensInstallPage(req) || options.siteOrigin === options.publicOrigin) return false
  await body()
  res.setHeader("vary", "accept, authorization")
  res.setHeader("cache-control", "no-store")
  redirect(res, options.siteOrigin + installPagePath)
  return true
}

export function listensForChanges(body: Buffer): boolean {
  const sent = parsedJson(body)
  return typeof sent === "object" && sent !== null && "method" in sent && sent.method === "subscriptions/listen"
}
