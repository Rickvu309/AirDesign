import { airaRoutes, countryHeader, readNoFields } from "@airdesign/catalog"

import { sessionJson, type AccountHttp, type AccountVisit } from "../account/account-route.js"
import { airaOffered, hostedLimits } from "./aira-limits.js"
import type { AiraSettings } from "./aira.js"
import { readUsage } from "../usage/aira-ledger.js"
import { vouchedByFront } from "../platform/forward-secret.js"

type UsageVisit = AccountVisit & {
  readonly now: () => number
  readonly options: { readonly aira?: Pick<AiraSettings, "on" | "key" | "limits"> | undefined }
}

export function airaUsageRoute<Visit extends UsageVisit>(
  http: AccountHttp<Visit>,
): {
  readonly method: "POST"
  readonly caller: "own-page"
  readonly path: typeof airaRoutes.usage.path
  readonly serve: (visit: Visit) => Promise<void>
} {
  return {
    method: airaRoutes.usage.method,
    caller: "own-page",
    path: airaRoutes.usage.path,
    serve: async (visit) => {
      const session = await sessionJson(http, visit)
      if (session === undefined) return
      if (!readNoFields(session.raw).ok) {
        http.sendJson(visit.res, 400, { ok: false, refusal: "field" })
        return
      }
      visit.res.setHeader("cache-control", "no-store")
      const { aira } = visit.options
      const limits = aira?.limits ?? hostedLimits
      const usage = await readUsage(visit.options.session, session.email, visit.now(), limits.allowance)
      http.sendJson(visit.res, 200, {
        ok: true,
        account: { email: session.email },
        usage,
        available: !limits.countries || airaOffered(visit.req.headers[countryHeader]),
        off: aira?.on !== true || aira.key === undefined,
        countryCheck: limits.countries,
        frontVouched: vouchedByFront(visit.req.headers),
      })
    },
  }
}
