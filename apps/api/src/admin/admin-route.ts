import type { ServerResponse } from "node:http"
import { adminRoutes, readAdminAsk, readAdminPersonAsk, readSessionCookie } from "@airdesign/catalog"

import type { AccountHttp, AccountVisit } from "../account/account-route.js"
import { findAccess } from "../account/account.js"
import { adminOverview, adminPeople, adminPerson, isAdmin, type AdminDesk } from "./admin-data.js"

type AdminVisit = AccountVisit & { readonly options: { readonly adminDesk: AdminDesk | undefined } }

async function viewerOf(visit: AdminVisit): Promise<string | undefined> {
  if (visit.options.adminDesk === undefined || visit.req.headers.authorization !== undefined) return undefined
  const token = readSessionCookie(visit.req.headers.cookie)
  return token === undefined ? undefined : (await findAccess(visit.options.session, token))?.email
}

type AdminHttp<Visit extends AdminVisit> = AccountHttp<Visit> & { readonly notFound: (res: ServerResponse) => void }

export function adminRouteList<Visit extends AdminVisit>(http: AdminHttp<Visit>) {
  return Object.entries(adminRoutes).map(([name, route]) => ({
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
}
