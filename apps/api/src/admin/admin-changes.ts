import type { AdminChange, AdminChanges } from "@airdesign/catalog"

import { accountRows } from "../account/account-counts.js"
import { feedbackChanges } from "../account/feedback-desk.js"
import type { Sql } from "../platform/pool.js"
import { creditChanges } from "../usage/credit-grants.js"
import { clipped } from "./admin-needs.js"

const shownChanges = 200

type Stored = {
  readonly id: string
  readonly at: Date
  readonly admin: string
  readonly by_agent: boolean | null
  readonly email: string
}

function shared(from: "credit" | "feedback", row: Stored, names: ReadonlyMap<string, string>) {
  return {
    id: `${from}-${row.id}`,
    at: row.at.toISOString(),
    by: row.admin,
    agent: row.by_agent,
    email: row.email,
    name: (names.get(row.email) ?? "").slice(0, 200),
  }
}

export async function changesPage(session: Sql): Promise<AdminChanges> {
  const [credits, feedback, accounts] = await Promise.all([
    creditChanges(session, shownChanges),
    feedbackChanges(session, shownChanges),
    accountRows(session),
  ])
  const names = new Map(accounts.map((account) => [account.email, account.name]))
  const items: AdminChange[] = [
    ...credits.rows.map((row) => ({
      ...shared("credit", row, names),
      kind: row.kind === "added" ? ("credits added" as const) : ("credits taken back" as const),
      cents: Math.abs(row.cents),
      note: row.note,
    })),
    ...feedback.rows.map((row) => ({
      ...shared("feedback", row, names),
      kind: row.handled ? ("feedback handled" as const) : ("feedback reopened" as const),
      words: clipped(row.text, 200),
    })),
  ]
  return {
    total: credits.total + feedback.total,
    items: items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, shownChanges),
  }
}
