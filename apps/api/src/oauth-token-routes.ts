import { type FormPairs, oauthRoutes, readRevokeRequest, readTokenRequest } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"

import { sourceOf } from "./account/sign-in-source.js"
import { answerSize, sendJson } from "./http-response.js"
import { readRegistration, registerClient } from "./oauth/clients.js"
import { revokeToken, tokenAnswer } from "./oauth/tokens.js"
import { parsedJson } from "./parsed-json.js"
import type { Route } from "./server.js"

type Visit = Parameters<Route["serve"]>[0]

async function readForm<Parsed>(
  visit: Visit,
  read: (contentType: unknown, pairs: FormPairs) => Parsed,
): Promise<Parsed | undefined> {
  const body = await visit.body()
  if (body === undefined) {
    answerSize(visit.res)
    return undefined
  }
  return read(visit.req.headers["content-type"], new URLSearchParams(body.toString("utf8")))
}

async function registerRoute(visit: Visit): Promise<void> {
  const body = await visit.body()
  if (body === undefined) {
    answerSize(visit.res)
    return
  }
  const parsed = readRegistration(parsedJson(body))
  if (!parsed.ok) {
    sendJson(visit.res, 400, { error: parsed.refusal })
    return
  }
  const answer = await registerClient(visit.options.session, parsed, sourceOf(visit.req, visit.options.forwardSecret))
  sendJson(visit.res, answer.status, answer.body)
}

async function tokenRoute(visit: Visit): Promise<void> {
  const { options, now, res } = visit
  res.setHeader("cache-control", "no-store")
  const parsed = await readForm(visit, (type, pairs) => readTokenRequest(type, pairs, visit.req.headers.authorization))
  if (parsed === undefined) return
  if (!parsed.ok) {
    sendJson(res, 400, { error: parsed.refusal })
    return
  }
  const answer = await tokenAnswer({ db: options.session, own: options.resource, now: now() }, parsed)
  sendJson(res, answer.status, answer.body)
}

async function revokeRoute(visit: Visit): Promise<void> {
  const { options, res } = visit
  res.setHeader("cache-control", "no-store")
  const parsed = await readForm(visit, readRevokeRequest)
  if (parsed === undefined) return
  const answer = await revokeToken(options.session, parsed.ok ? parsed.token : undefined)
  sendJson(res, answer.status, answer.body)
}

export const oauthTokenRoutes: readonly Route[] = [
  { method: "POST", caller: "oauth-client", path: oauthRoutes.register.path, serve: registerRoute },
  { method: "POST", caller: "oauth-client", path: oauthRoutes.token.path, serve: tokenRoute, cap: limits.form },
  { method: "POST", caller: "oauth-client", path: oauthRoutes.revoke.path, serve: revokeRoute, cap: limits.form },
]
