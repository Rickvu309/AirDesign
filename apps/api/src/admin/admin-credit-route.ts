import { adminCreditRoutes } from "@airdesign/catalog"

import { changeCredits } from "./admin-credits.js"
import { isAdmin } from "./admin-data.js"
import { viewerOf, type AdminHttp, type AdminVisit } from "./admin-viewer.js"

export function adminCreditRouteList<Visit extends AdminVisit>(http: AdminHttp<Visit>) {
  return Object.values(adminCreditRoutes).map((route) => ({
    method: route.method,
    caller: "admin" as const,
    path: route.path,
    serve: async (visit: Visit) => {
      const desk = visit.options.adminDesk
      const viewer = await viewerOf(visit)
      if (!isAdmin(desk, viewer)) {
        await visit.body()
        http.notFound(visit.res)
        return
      }
      const signed = await http.signedJson(visit)
      if (signed === undefined) return
      const parsed = route.read(signed.raw)
      if (!parsed.ok) {
        http.sendJson(visit.res, 400, parsed)
        return
      }
      const { ok: _ok, ...ask } = parsed
      const answer = await changeCredits(visit.options.session, desk, signed.email, ask, false)
      if (answer === "not-found") {
        visit.res.removeHeader("set-cookie")
        http.notFound(visit.res)
        return
      }
      visit.res.setHeader("cache-control", "no-store")
      http.sendJson(visit.res, answer.ok ? 200 : 409, answer)
    },
  }))
}
