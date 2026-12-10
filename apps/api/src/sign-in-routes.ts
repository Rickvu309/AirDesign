import type { IncomingMessage, ServerResponse } from "node:http"

import {
  readCode,
  readEmail,
  readLinkToken,
  readSignInCookie,
  signInElsewherePath,
  signInRoutes,
} from "@airdesign/catalog"

import { acceptCode, acceptLink, anyAccount, issueMail, newBrowser } from "./account/account.js"
import { signedInCookies, signInCookie } from "./account/session-cookie.js"
import { sourceOf } from "./account/sign-in-source.js"
import type { ApiOptions } from "./api-options.js"
import { redirect, sendJson } from "./http-response.js"
import { ownPage, sentJson } from "./own-page.js"
import type { Track } from "./signals/signals.js"
import { emailAnswer, localAsk } from "./sign-in-link.js"

type SignInOptions = Pick<
  ApiOptions,
  "session" | "showSignInLink" | "publicOrigin" | "siteOrigin" | "send" | "forwardSecret" | "cookieDomain"
> & { readonly track: Track }

export type SignInVisit = {
  readonly options: SignInOptions
  readonly req: IncomingMessage
  readonly res: ServerResponse
  readonly query: URLSearchParams
  readonly body: () => Promise<unknown>
}

type Json<Visit> = (visit: Visit) => Promise<{ readonly raw: unknown } | undefined>

async function emailRoute<Visit extends SignInVisit>(json: Json<Visit>, visit: Visit): Promise<void> {
  if (!(await ownPage(visit))) return
  const body = await json(visit)
  if (body === undefined) return
  const parsed = readEmail(body.raw)
  const { options, req, res } = visit
  if (!sentJson(req)) {
    sendJson(res, 400, { ok: false, refusal: "field" })
    return
  }
  if (!parsed.ok) {
    sendJson(res, 400, parsed)
    return
  }
  const local = localAsk(options, req)
  const first = local && !(await anyAccount(options.session))
  const browser = readSignInCookie(req.headers.cookie) ?? newBrowser()
  const ask = { email: parsed.email, browser, source: sourceOf(req, options.forwardSecret), first }
  const issued = await issueMail(options.session, ask, options.publicOrigin, options.send)
  const cookies = [signInCookie(browser, options.cookieDomain)]
  if (issued.kind === "busy") sendJson(res, 429, { ok: false, refusal: "busy", minutes: issued.minutes }, cookies)
  else sendJson(res, 202, emailAnswer(local, first, issued.kind === "sent" ? issued.link : undefined), cookies)
}

async function codeRoute<Visit extends SignInVisit>(json: Json<Visit>, visit: Visit): Promise<void> {
  if (!(await ownPage(visit))) return
  const body = await json(visit)
  if (body === undefined) return
  const parsed = readCode(body.raw)
  const { options, req, res } = visit
  if (!parsed.ok) {
    sendJson(res, 400, parsed)
    return
  }
  const asked = { email: parsed.email, code: parsed.code, browser: readSignInCookie(req.headers.cookie) }
  const session = await acceptCode(options.session, asked, options.showSignInLink === true)
  if (session === undefined) {
    sendJson(res, 401, { ok: false, refusal: "code" })
    return
  }
  if (session.created) options.track(session.email, { event: "signed_up", properties: {} })
  sendJson(res, 200, { ok: true }, await signedInCookies(options.session, options.cookieDomain, session.token))
}

async function linkRoute({ options, query, req, res }: SignInVisit): Promise<void> {
  const token = readLinkToken(query.get("token"))
  const expired = `${options.siteOrigin}/sign-in/expired`
  if (token === undefined) {
    redirect(res, expired)
    return
  }
  const opened = { link: token, browser: readSignInCookie(req.headers.cookie) }
  const session = await acceptLink(options.session, opened, options.showSignInLink === true)
  if (session === "elsewhere") {
    redirect(res, `${options.siteOrigin}${signInElsewherePath}`)
    return
  }
  if (session === undefined) {
    redirect(res, expired)
    return
  }
  if (session.created) options.track(session.email, { event: "signed_up", properties: {} })
  redirect(res, "/", await signedInCookies(options.session, options.cookieDomain, session.token))
}

export function signInRouteList<Visit extends SignInVisit>(json: Json<Visit>) {
  return [
    {
      method: "POST",
      caller: "own-page",
      path: signInRoutes.email.path,
      serve: (visit: Visit) => emailRoute(json, visit),
    },
    {
      method: "POST",
      caller: "own-page",
      path: signInRoutes.code.path,
      serve: (visit: Visit) => codeRoute(json, visit),
    },
    { method: "GET", caller: "anyone", path: signInRoutes.link.path, serve: (visit: Visit) => linkRoute(visit) },
  ] as const
}
