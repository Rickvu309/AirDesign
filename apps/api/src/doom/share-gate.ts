import type { ServerResponse } from "node:http"

import { type ShareGate, shareGateRoute } from "@airdesign/catalog"

import type { Sql } from "../platform/pool.js"
import type { PeopleOf } from "./deck-share.js"

const gateSql = `
select owner, name, link_role as role from deck.doom
where id = $1 and link_access = 'everyone' and trashed is null`

const refused: ShareGate = { ok: false, refusal: "deck" }

export async function shareGate(db: Sql, raw: unknown, people: PeopleOf): Promise<ShareGate> {
  const parsed = shareGateRoute.read(raw)
  if (!parsed.ok) return refused
  const row = (await db.query<{ owner: string; name: string; role: "can-view" | "can-edit" }>(gateSql, [parsed.deck]))
    .rows[0]
  if (row === undefined) return refused
  const owner = (await people([row.owner])).get(row.owner)?.name || null
  return { ok: true, name: row.name, owner, role: row.role }
}

type GateVisit = {
  readonly options: { readonly deck: Sql }
  readonly query: URLSearchParams
  readonly res: ServerResponse
  readonly body: () => Promise<unknown>
}

export function shareGateHttp<Visit extends GateVisit>(http: {
  readonly people: (visit: Visit) => PeopleOf
  readonly sendJson: (res: ServerResponse, status: number, body: unknown) => void
}) {
  return {
    method: "GET" as const,
    path: shareGateRoute.path,
    serve: async (visit: Visit) => {
      await visit.body()
      const answer = await shareGate(visit.options.deck, Object.fromEntries(visit.query), http.people(visit))
      visit.res.setHeader("cache-control", "no-store")
      visit.res.setHeader("x-robots-tag", "noindex")
      http.sendJson(visit.res, 200, answer)
    },
  }
}
