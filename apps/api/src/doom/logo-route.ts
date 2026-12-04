import type { ServerResponse } from "node:http"

import { brandQuery, logoRoutes } from "@airdesign/catalog"

import type { Sql } from "../platform/pool.js"
import { findLogos, logoAnswer, type LogoFinder } from "./brand-logo.js"

type LogoVisit = {
  readonly options: { readonly deck: Sql }
  readonly res: ServerResponse
  readonly body: () => Promise<Buffer | undefined>
}

type LogoHttp<Visit> = {
  readonly signedIn: (visit: Visit) => Promise<string | undefined>
  readonly answerSize: (res: ServerResponse) => void
  readonly parsedJson: (body: Buffer) => unknown
  readonly sendJson: (res: ServerResponse, status: number, body: unknown) => void
}

export function logoRoute<Visit extends LogoVisit>(http: LogoHttp<Visit>, finder: (visit: Visit) => LogoFinder) {
  return {
    method: "POST" as const,
    path: logoRoutes.find.path,
    serve: async (visit: Visit) => {
      if ((await http.signedIn(visit)) === undefined) return
      const body = await visit.body()
      if (body === undefined) {
        http.answerSize(visit.res)
        return
      }
      const parsed = logoRoutes.find.read(http.parsedJson(body))
      const query = parsed.ok ? brandQuery(parsed.query) : undefined
      if (query === undefined) {
        http.sendJson(visit.res, 200, { ok: false, refusal: "field" })
        return
      }
      const found = await findLogos(visit.options.deck, query, finder(visit))
      http.sendJson(
        visit.res,
        200,
        found.ok ? { ok: true, logos: found.logos.map(logoAnswer) } : { ok: false, refusal: found.miss },
      )
    },
  }
}
