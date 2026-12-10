import { oauthRoutes, readApprovalRequest, readClientRequest } from "@airdesign/catalog"
import { admitCaller } from "./account/caller-log.js"
import { approve, describeClient, type ConsentHost } from "./oauth/consent.js"
import type { JsonHttp } from "./platform/json-route.js"
import type { Route } from "./server.js"

type Visit = Parameters<Route["serve"]>[0]

function consentHost({ options, now }: Visit, email: string): ConsentHost {
  const at = now()
  return {
    db: options.session,
    clients: options.clients,
    own: options.resource,
    now: at,
    admit: async () => (await admitCaller(options.session, email, "client", at)).ok,
  }
}

export function oauthConsentRoutes({ signedJson, sendJson }: JsonHttp<Visit>): readonly Route[] {
  return [
    {
      method: "POST",
      caller: "own-page",
      path: oauthRoutes.client.path,
      serve: async (visit) => {
        const { res } = visit
        const signed = await signedJson(visit)
        if (signed === undefined) return
        const parsed = readClientRequest(signed.raw)
        if (!parsed.ok) {
          sendJson(res, 400, parsed)
          return
        }
        const answer = await describeClient(consentHost(visit, signed.email), parsed)
        sendJson(res, answer.status, answer.body)
      },
    },
    {
      method: "POST",
      caller: "own-page",
      path: oauthRoutes.approve.path,
      serve: async (visit) => {
        const { options, res } = visit
        const signed = await signedJson(visit)
        if (signed === undefined) return
        const parsed = readApprovalRequest(signed.raw)
        if (!parsed.ok) {
          sendJson(res, 400, parsed)
          return
        }
        const answer = await approve(consentHost(visit, signed.email), parsed, signed.email, options.track)
        sendJson(res, answer.status, answer.body)
      },
    },
  ]
}
