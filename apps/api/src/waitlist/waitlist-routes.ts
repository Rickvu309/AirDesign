import type { IncomingMessage, ServerResponse } from "node:http"

import { readEmail, readLeaveToken, waitlistRoutes } from "@airdesign/catalog"

import { sourceOf } from "../account/sign-in-source.js"
import type { Sql } from "../platform/pool.js"
import type { Track } from "../signals/signals.js"
import { joinWaitlist, leaveWaitlist } from "./waitlist.js"

export type WaitlistVisit = {
  readonly options: { readonly session: Sql; readonly forwardSecret?: string | undefined; readonly track: Track }
  readonly req: IncomingMessage
  readonly res: ServerResponse
}

export type WaitlistHttp<Visit extends WaitlistVisit> = {
  readonly ownPage: (visit: Visit) => Promise<boolean>
  readonly jsonBody: (visit: Visit) => Promise<{ readonly raw: unknown } | undefined>
  readonly sentJson: (req: IncomingMessage) => boolean
  readonly sendJson: (res: ServerResponse, status: number, body: unknown) => void
}

async function bodyOf<Visit extends WaitlistVisit>(
  http: WaitlistHttp<Visit>,
  visit: Visit,
): Promise<{ readonly raw: unknown } | undefined> {
  if (!(await http.ownPage(visit))) return undefined
  const body = await http.jsonBody(visit)
  if (body === undefined) return undefined
  if (http.sentJson(visit.req)) return body
  http.sendJson(visit.res, 400, { ok: false, refusal: "field" })
  return undefined
}

async function join<Visit extends WaitlistVisit>(http: WaitlistHttp<Visit>, visit: Visit): Promise<void> {
  const body = await bodyOf(http, visit)
  if (body === undefined) return
  const { options, req, res } = visit
  const parsed = readEmail(body.raw)
  if (!parsed.ok) {
    http.sendJson(res, 400, parsed)
    return
  }
  const joined = await joinWaitlist(options.session, parsed.email, sourceOf(req, options.forwardSecret))
  if ("minutes" in joined) {
    http.sendJson(res, 429, { ok: false, refusal: "busy", minutes: joined.minutes })
    return
  }
  options.track(undefined, { event: "pro_waitlist_joined", properties: {} })
  http.sendJson(res, 200, { ok: true, token: joined.token })
}

async function leave<Visit extends WaitlistVisit>(http: WaitlistHttp<Visit>, visit: Visit): Promise<void> {
  const body = await bodyOf(http, visit)
  if (body === undefined) return
  const { options, res } = visit
  const parsed = readLeaveToken(body.raw)
  if (!parsed.ok) {
    http.sendJson(res, 400, parsed)
    return
  }
  if (await leaveWaitlist(options.session, parsed.token))
    options.track(undefined, { event: "pro_waitlist_left", properties: {} })
  http.sendJson(res, 200, { ok: true })
}

export function waitlistRouteList<Visit extends WaitlistVisit>(http: WaitlistHttp<Visit>) {
  return [
    { method: "POST", caller: "own-page", path: waitlistRoutes.join.path, serve: (visit: Visit) => join(http, visit) },
    {
      method: "POST",
      caller: "own-page",
      path: waitlistRoutes.leave.path,
      serve: (visit: Visit) => leave(http, visit),
    },
  ] as const
}
