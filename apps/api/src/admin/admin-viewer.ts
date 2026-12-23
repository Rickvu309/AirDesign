import type { ServerResponse } from "node:http"
import { readSessionCookie } from "@airdesign/catalog"

import type { AccountHttp, AccountVisit } from "../account/account-route.js"
import { findAccess } from "../account/account.js"
import type { AdminDesk } from "./admin-data.js"

export type AdminVisit = AccountVisit & { readonly options: { readonly adminDesk: AdminDesk | undefined } }

export async function viewerOf(visit: AdminVisit): Promise<string | undefined> {
  if (visit.options.adminDesk === undefined || visit.req.headers.authorization !== undefined) return undefined
  const token = readSessionCookie(visit.req.headers.cookie)
  return token === undefined ? undefined : (await findAccess(visit.options.session, token))?.email
}

export type AdminHttp<Visit extends AdminVisit> = AccountHttp<Visit> & {
  readonly notFound: (res: ServerResponse) => void
}
