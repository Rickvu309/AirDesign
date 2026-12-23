import { adminRoutes, readAdminAsk, readAdminPersonAsk } from "@airdesign/catalog"

import { adminCreditRouteList } from "./admin-credit-route.js"
import { adminOverview, adminPeople, adminPerson, isAdmin } from "./admin-data.js"
import { viewerOf, type AdminHttp, type AdminVisit } from "./admin-viewer.js"

export function adminRouteList<Visit extends AdminVisit>(http: AdminHttp<Visit>) {
  const views = Object.entries(adminRoutes).map(([name, route]) => ({
    method: route.method,
    caller: "admin" as const,
    path: route.path,
    serve: async (visit: Visit) => {
      const desk = visit.options.adminDesk
      if (!isAdmin(desk, await viewerOf(visit))) {
        await visit.body()
        http.notFound(visit.res)
        return
      }
      const signed = await http.signedJson(visit)
      if (signed === undefined) return
      const deps = { session: visit.options.session, deck: visit.options.deck, desk }
      const person = name === "person" ? readAdminPersonAsk(signed.raw) : undefined
      const parsed = person ?? readAdminAsk(signed.raw)
      if (!parsed.ok) {
        http.sendJson(visit.res, 400, parsed)
        return
      }
      const answer =
        person?.ok === true
          ? await adminPerson(deps, signed.email, person)
          : name === "people"
            ? await adminPeople(deps, signed.email, parsed)
            : await adminOverview(deps, signed.email, parsed)
      if (answer === "not-found") {
        visit.res.removeHeader("set-cookie")
        http.notFound(visit.res)
        return
      }
      visit.res.setHeader("cache-control", "no-store")
      http.sendJson(visit.res, 200, answer)
    },
  }))
  return [...views, ...adminCreditRouteList(http)]
}
