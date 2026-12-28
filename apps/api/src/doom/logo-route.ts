import type { ServerResponse } from "node:http"

import { brandQuery, logoRoutes } from "@airdesign/catalog"

import type { JsonHttp } from "../platform/json-route.js"
import type { PictureSearch } from "../picture-search/picture-search.js"
import type { Sql } from "../platform/pool.js"
import { findLogos, logoAnswer, type LogoFinder } from "./brand-logo.js"

const siteWait = 9_000

type LogoVisit = {
  readonly options: { readonly deck: Sql; readonly pictures?: PictureSearch }
  readonly res: ServerResponse
}

export function logoRoute<Visit extends LogoVisit>(
  http: JsonHttp<Visit>,
  finder: (visit: Visit, email: string) => LogoFinder,
) {
  return {
    method: "POST" as const,
    caller: "own-page" as const,
    path: logoRoutes.find.path,
    serve: async (visit: Visit) => {
      const signed = await http.signedJson(visit)
      if (signed === undefined) return
      const parsed = logoRoutes.find.read(signed.raw)
      const query = parsed.ok ? brandQuery(parsed.query) : undefined
      if (query === undefined) {
        http.sendJson(visit.res, 200, { ok: false, refusal: "field" })
        return
      }
      const found = await findLogos(visit.options.deck, query, finder(visit, signed.email))
      http.sendJson(
        visit.res,
        200,
        found.ok ? { ok: true, logos: found.logos.map(logoAnswer) } : { ok: false, refusal: found.miss },
      )
    },
  }
}

export function siteRoute<Visit extends LogoVisit>(
  http: JsonHttp<Visit>,
  finder: (visit: Visit, email: string) => Pick<LogoFinder, "admit">,
) {
  return {
    method: "POST" as const,
    caller: "own-page" as const,
    path: logoRoutes.site.path,
    serve: async (visit: Visit) => {
      const signed = await http.signedJson(visit)
      if (signed === undefined) return
      const parsed = logoRoutes.site.read(signed.raw)
      const { admit } = finder(visit, signed.email)
      const refusal = !parsed.ok ? "field" : (await admit?.()) === false ? "limit" : undefined
      if (!parsed.ok || refusal !== undefined) {
        http.sendJson(visit.res, 200, { ok: false, refusal })
        return
      }
      const picture = await visit.options.pictures?.lead(parsed.page, AbortSignal.timeout(siteWait))
      http.sendJson(visit.res, 200, picture === undefined ? { ok: false, refusal: "none" } : { ok: true, picture })
    },
  }
}
