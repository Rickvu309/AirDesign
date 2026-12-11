import type { IncomingMessage } from "node:http"
import { readSessionCookie } from "@airdesign/catalog"

import { findAccess } from "./account/account.js"
import { sourceOf } from "./account/sign-in-source.js"
import { anonymousLane } from "./platform/fair-queue.js"
import type { Sql } from "./platform/pool.js"

export async function fontLane(db: Sql, req: IncomingMessage, forwardSecret: string | undefined): Promise<string> {
  const token = readSessionCookie(req.headers.cookie)
  const access = token === undefined ? undefined : await findAccess(db, token).catch(() => undefined)
  if (access !== undefined) return access.email
  const source = sourceOf(req, forwardSecret)
  return source === undefined ? anonymousLane : `visitor ${source}`
}
