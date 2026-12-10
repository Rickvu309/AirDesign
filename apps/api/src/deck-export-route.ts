import { deckExportRoute } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"
import type { JsonHttp } from "./platform/json-route.js"
import type { Route } from "./server.js"

type Visit = Parameters<Route["serve"]>[0]

export function exportRoute({ signedJson, sendJson }: JsonHttp<Visit>): Route {
  return {
    method: deckExportRoute.method,
    caller: "own-page",
    path: deckExportRoute.path,
    cap: limits.form,
    serve: async (visit) => {
      const signed = await signedJson(visit)
      if (signed === undefined) return
      const parsed = deckExportRoute.read(signed.raw)
      if (!parsed.ok) {
        sendJson(visit.res, 400, parsed)
        return
      }
      visit.options.track(signed.email, {
        event: "deck_exported",
        properties: { slides: parsed.slides, format: parsed.format ?? "pdf" },
      })
      sendJson(visit.res, 200, { ok: true })
    },
  }
}
