import { adminRoutes, adminServiceRoute, adminStorageRoute } from "@airdesign/catalog"

import { adminAgents } from "./admin-agents.js"
import { adminCreditRouteList } from "./admin-credit-route.js"
import { adminFeedbackRoute } from "./admin-feedback-route.js"
import {
  adminAiraView,
  adminChanges,
  adminFeedback,
  adminOverview,
  adminPeople,
  adminPerson,
  adminWaitlist,
  isAdmin,
  type AdminDeps,
} from "./admin-data.js"
import { adminHealth } from "./admin-health.js"
import { adminService } from "./admin-services.js"
import { adminStorage } from "./admin-storage.js"
import { viewerOf, type AdminHttp, type AdminVisit } from "./admin-viewer.js"

type AdminRead<Ask> = {
  readonly path: string
  readonly method: "POST"
  readonly read: (raw: unknown) => ({ readonly ok: true } & Ask) | { readonly ok: false }
}

export function adminRouteList<Visit extends AdminVisit>(http: AdminHttp<Visit>) {
  function view<Ask>(
    route: AdminRead<Ask>,
    answerOf: (deps: AdminDeps, viewer: string | undefined, ask: Ask) => Promise<object | "not-found">,
  ) {
    return {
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
        const parsed = route.read(signed.raw)
        if (!parsed.ok) {
          http.sendJson(visit.res, 400, parsed)
          return
        }
        const deps = { session: visit.options.session, deck: visit.options.deck, desk }
        const answer = await answerOf(deps, signed.email, parsed)
        if (answer === "not-found") {
          visit.res.removeHeader("set-cookie")
          http.notFound(visit.res)
          return
        }
        visit.res.setHeader("cache-control", "no-store")
        http.sendJson(visit.res, 200, answer)
      },
    }
  }
  return [
    view(adminRoutes.overview, adminOverview),
    view(adminRoutes.people, adminPeople),
    view(adminRoutes.waitlist, adminWaitlist),
    view(adminRoutes.feedback, adminFeedback),
    view(adminRoutes.agents, adminAgents),
    view(adminRoutes.person, adminPerson),
    view(adminRoutes.aira, adminAiraView),
    view(adminRoutes.health, adminHealth),
    view(adminStorageRoute, adminStorage),
    view(adminRoutes.changes, adminChanges),
    view(adminServiceRoute, adminService),
    ...adminCreditRouteList(http),
    adminFeedbackRoute(http),
  ]
}
