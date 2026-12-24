import type { AdminStorage } from "@airdesign/catalog"

import { accountRows } from "../account/account-counts.js"
import { spaceUsed, type SpaceUsed } from "../doom/space-counts.js"
import { inTransaction, type Sql } from "../platform/pool.js"
import { isAdmin, type AdminDeps, type AdminDesk } from "./admin-data.js"

const keptFor = 15 * 60_000

type Count = { readonly at: number; readonly took: number; readonly used: SpaceUsed }

const counts = new WeakMap<AdminDesk, { readonly at: number; readonly count: Promise<Count> }>()

async function countSpace(desk: AdminDesk, deck: Sql): Promise<Count> {
  const at = desk.now()
  const used = await inTransaction(deck, async (client) => {
    await client.query(`set local statement_timeout = ${String(desk.countWait)}`)
    return spaceUsed(client)
  })
  return { at, took: Math.max(0, desk.now() - at), used }
}

function keptCount(desk: AdminDesk, deck: Sql): Promise<Count> {
  const now = desk.now()
  const found = counts.get(desk)
  if (found !== undefined && now - found.at < keptFor) return found.count
  const count = countSpace(desk, deck)
  counts.set(desk, { at: now, count })
  count.catch(() => {
    if (counts.get(desk)?.count === count) counts.delete(desk)
  })
  return count
}

export async function adminStorage(deps: AdminDeps, viewer: string | undefined): Promise<AdminStorage | "not-found"> {
  const desk = deps.desk
  if (!isAdmin(desk, viewer)) return "not-found"
  const [{ at, took, used }, accounts] = await Promise.all([keptCount(desk, deps.deck), accountRows(deps.session)])
  const names = new Map(accounts.map((account) => [account.email, account.name.slice(0, 200)]))
  return {
    at: new Date(at).toISOString(),
    took,
    ...used,
    tables: [...used.tables],
    people: used.people.flatMap(({ email, bytes }) =>
      bytes < 1
        ? []
        : [
            {
              email,
              name: names.get(email) ?? "",
              team: desk.team.has(email.toLowerCase()),
              bytes: Math.round(bytes),
            },
          ],
    ),
  }
}
