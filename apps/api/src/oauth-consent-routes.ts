import { oauthRoutes, readApprovalRequest, readClientRequest } from "@airdesign/catalog"
import { approve, describeClient } from "./oauth/consent.js"
import type { JsonHttp } from "./platform/json-route.js"
import type { Route } from "./server.js"

type Visit = Parameters<Route["serve"]>[0]

export function oauthConsentRoutes({ signedJson, sendJson }: JsonHttp<Visit>): readonly Route[] {
  return [
    {
      method: "POST",
      caller: "own-page",
      path: oauthRoutes.client.path,
      serve: async (visit) => {
        const { options, now, res } = visit
        const signed = await signedJson(visit)
        if (signed === undefined) return
        const parsed = readClientRequest(signed.raw)
        if (!parsed.ok) {
          sendJson(res, 400, parsed)
          return
        }
        const answer = await describeClient(
          { db: options.session, clients: options.clients, own: options.resource, now: now() },
          parsed,
        )
        sendJson(res, answer.status, answer.body)
      },
    },
    {
      method: "POST",
      caller: "own-page",
      path: oauthRoutes.approve.path,
      serve: async (visit) => {
        const { options, now, res } = visit
        const signed = await signedJson(visit)
        if (signed === undefined) return
        const parsed = readApprovalRequest(signed.raw)
        if (!parsed.ok) {
          sendJson(res, 400, parsed)
          return
        }
        const answer = await approve(
          { db: options.session, clients: options.clients, own: options.resource, now: now() },
          parsed,
          signed.email,
          options.track,
        )
        sendJson(res, answer.status, answer.body)
      },
    },
  ]
}
