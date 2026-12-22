import { createHash } from "node:crypto"
import type { IncomingMessage, ServerResponse } from "node:http"
import { limits, mediaSize, mediaTypeOf } from "@airdesign/doom"

import { FolderOriginalStore, filesPath } from "./platform/folder-original-store.js"
import { savedAs, type OriginalStore } from "./platform/original-store.js"

type FilesVisit = {
  readonly options: { readonly originals?: OriginalStore | undefined }
  readonly req: IncomingMessage
  readonly res: ServerResponse
  readonly query: URLSearchParams
  readonly body: () => Promise<Buffer | undefined>
}

function answer(res: ServerResponse, status: number, text: string): void {
  res.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }).end(text)
}

async function serveFiles({ options, req, res, query, body }: FilesVisit): Promise<void> {
  const store = options.originals
  const permit = store instanceof FolderOriginalStore ? store.permit(query, req.method ?? "") : undefined
  if (!(store instanceof FolderOriginalStore) || permit === undefined) {
    await body()
    answer(res, 403, "This file address is wrong or has expired.")
    return
  }
  if (permit.bytes === undefined) {
    const bytes = await store.read(permit.key)
    if (bytes === undefined) {
      answer(res, 404, "This file is gone.")
      return
    }
    res
      .writeHead(200, {
        ...savedAs(permit.name),
        "content-length": String(bytes.byteLength),
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; sandbox",
      })
      .end(Buffer.from(bytes))
    return
  }
  const sent = await body()
  if (sent === undefined) {
    answer(res, 413, "This file is larger than its upload address allows.")
    return
  }
  const named = createHash("sha256").update(sent).digest("hex") === permit.key.split("/").at(-1)
  if (req.headers["if-none-match"] !== "*" || sent.byteLength !== permit.bytes || !named) {
    answer(res, 400, "This upload does not match its upload address.")
    return
  }
  const type = mediaTypeOf(sent)
  const size = type === null || type === "image/svg+xml" ? undefined : mediaSize(sent)
  if (type === null || (size !== undefined && (size === null || size.width * size.height > limits.pixels))) {
    answer(res, 415, "This file is not a picture AirDesign can show, or it is over 40 megapixels.")
    return
  }
  if (!(await store.create(permit.key, sent))) {
    answer(res, 412, "This file is already stored.")
    return
  }
  answer(res, 200, "")
}

export const filesRoute = {
  method: "any",
  caller: "link-or-token",
  path: filesPath,
  serve: serveFiles,
  cap: limits.media,
} as const
