import { deckExportRoute } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"
import type { Route } from "./server.js"

type Visit = Parameters<Route["serve"]>[0]
type Read = typeof deckExportRoute.read
type ExportHttp = {
  readonly signedIn: (visit: Visit) => Promise<string | undefined>
  readonly readJson: (visit: Visit, read: Read) => Promise<ReturnType<Read> | undefined>
  readonly sendJson: (res: Visit["res"], status: number, body: unknown) => void
}

export function exportRoute({ signedIn, readJson, sendJson }: ExportHttp): Route {
  return {
    method: deckExportRoute.method,
    path: deckExportRoute.path,
    cap: limits.form,
    serve: async (visit) => {
      const email = await signedIn(visit)
      if (email === undefined) return
      const parsed = await readJson(visit, deckExportRoute.read)
      if (parsed === undefined) return
      if (!parsed.ok) {
        sendJson(visit.res, 400, parsed)
        return
      }
      visit.options.track(email, { event: "deck_exported", properties: { slides: parsed.slides } })
      sendJson(visit.res, 200, { ok: true })
    },
  }
}
