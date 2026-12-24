import { adminFeedbackChange } from "@airdesign/catalog"

import { isAdmin } from "./admin-data.js"
import { handleFeedback } from "./admin-feedback.js"
import { viewerOf, type AdminHttp, type AdminVisit } from "./admin-viewer.js"

export function adminFeedbackRoute<Visit extends AdminVisit>(http: AdminHttp<Visit>) {
  return {
    method: adminFeedbackChange.method,
    caller: "admin" as const,
    path: adminFeedbackChange.path,
    serve: async (visit: Visit) => {
      const desk = visit.options.adminDesk
      if (!isAdmin(desk, await viewerOf(visit))) {
        await visit.body()
        http.notFound(visit.res)
        return
      }
      const signed = await http.signedJson(visit)
      if (signed === undefined) return
      if (!isAdmin(desk, signed.email)) {
        visit.res.removeHeader("set-cookie")
        http.notFound(visit.res)
        return
      }
      const ask = adminFeedbackChange.read(signed.raw)
      if (!ask.ok) {
        http.sendJson(visit.res, 400, ask)
        return
      }
      const answer = await handleFeedback(visit.options.session, desk.now(), signed.email, ask, false)
      visit.res.setHeader("cache-control", "no-store")
      http.sendJson(visit.res, answer.ok ? 200 : 409, answer)
    },
  }
}
