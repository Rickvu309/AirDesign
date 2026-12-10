import { createHmac } from "node:crypto"
import type { ServerResponse } from "node:http"

import { intercomTokenRoute } from "@airdesign/catalog"

import { accountId } from "../signals/signals.js"
import type { AccountVisit } from "./account-route.js"

const tokenSeconds = 600

export type IntercomSecrets = {
  readonly messengerSecret: string
  readonly userSecret: string
}

type TokenVisit = AccountVisit & {
  readonly now: () => number
  readonly options: AccountVisit["options"] & { readonly intercom?: IntercomSecrets }
}

type TokenHttp<Visit extends TokenVisit> = {
  readonly signedIn: (visit: Visit) => Promise<string | undefined>
  readonly sendJson: (res: ServerResponse, status: number, body: unknown) => void
  readonly notFound: (res: ServerResponse) => void
}

function encoded(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url")
}

function signedToken(secrets: IntercomSecrets, email: string, name: string | null, now: number): string {
  const header = encoded({ alg: "HS256", typ: "JWT" })
  const claims = encoded({
    user_id: accountId(secrets.userSecret, email),
    email,
    ...(name ? { name } : {}),
    exp: Math.floor(now / 1000) + tokenSeconds,
  })
  const signature = createHmac("sha256", secrets.messengerSecret).update(`${header}.${claims}`).digest("base64url")
  return `${header}.${claims}.${signature}`
}

export function intercomTokenHttp<Visit extends TokenVisit>(
  http: TokenHttp<Visit>,
): {
  readonly method: typeof intercomTokenRoute.method
  readonly caller: "own-page"
  readonly path: typeof intercomTokenRoute.path
  readonly serve: (visit: Visit) => Promise<void>
} {
  return {
    method: intercomTokenRoute.method,
    caller: "own-page",
    path: intercomTokenRoute.path,
    serve: async (visit) => {
      const email = await http.signedIn(visit)
      if (email === undefined) return
      await visit.body()
      const secrets = visit.options.intercom
      if (secrets === undefined) {
        http.notFound(visit.res)
        return
      }
      const account = await visit.options.session.query<{ name: string | null }>(
        "select name from session.account where email = $1",
        [email],
      )
      visit.res.setHeader("cache-control", "no-store")
      http.sendJson(visit.res, 200, { token: signedToken(secrets, email, account.rows[0]?.name ?? null, visit.now()) })
    },
  }
}
