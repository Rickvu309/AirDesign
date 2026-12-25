import type { ServerResponse } from "node:http"
import { mediaTypeOf } from "@airdesign/doom"

import type { Sent } from "./media.js"

const pictureHeaders = {
  "cache-control": "private, max-age=31536000, immutable",
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; sandbox",
} as const

export function sendPicture(res: ServerResponse, bytes: Sent, more: Readonly<Record<string, string>> = {}): void {
  if (bytes === "busy") {
    res.writeHead(503, { ...more, "cache-control": "no-store", "retry-after": "5" })
    res.end()
    return
  }
  if (bytes === undefined) {
    res.writeHead(404, { ...more, "cache-control": "no-store" })
    res.end()
    return
  }
  if ("url" in bytes) {
    res.writeHead(302, { ...more, "cache-control": "no-store", location: bytes.url })
    res.end()
    return
  }
  res.writeHead(200, {
    ...pictureHeaders,
    ...more,
    "content-type": mediaTypeOf(bytes) ?? "application/octet-stream",
    "content-length": String(bytes.byteLength),
  })
  res.end(bytes)
}
