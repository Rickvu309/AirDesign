import type { AdminFeedbackAnswer, AdminFeedbackAsk, AdminFeedbackItem } from "@airdesign/catalog"

import { feedbackRows, feedbackTotals, markFeedback, type FeedbackRow } from "../account/feedback-desk.js"
import type { Sql } from "../platform/pool.js"
import { clipped } from "./admin-needs.js"
import type { SourceDesk } from "./admin-ask.js"

const shownItems = 200

export function feedbackShown(desk: SourceDesk, rows: readonly FeedbackRow[], most: number): AdminFeedbackItem[] {
  return rows.map((row) => ({
    id: row.id,
    at: row.at.toISOString(),
    email: row.email,
    name: row.name.slice(0, 200),
    words: clipped(row.text, most),
    from: row.sender,
    page: row.page,
    version: row.version.slice(0, 120),
    issue: desk.settings.linear === undefined ? null : row.linear_issue,
    handled: row.handled === null ? null : { at: row.handled.at.toISOString(), by: row.handled.by },
  }))
}

export async function feedbackPage(session: Sql, desk: SourceDesk, without: readonly string[]) {
  const [totals, open, handled] = await Promise.all([
    feedbackTotals(session, { without }),
    feedbackRows(session, { without, handled: false, most: shownItems }),
    feedbackRows(session, { without, handled: true, most: shownItems }),
  ])
  return {
    open: { total: totals.open, items: feedbackShown(desk, open, 4_000) },
    handled: { total: totals.handled, items: feedbackShown(desk, handled, 4_000) },
  }
}

export async function handleFeedback(
  session: Sql,
  now: number,
  viewer: string,
  ask: AdminFeedbackAsk,
  agent: boolean,
): Promise<AdminFeedbackAnswer> {
  const handled = await markFeedback(session, { ...ask, by: viewer.toLowerCase(), agent, now })
  if (handled === "gone") return { ok: false, refusal: "gone" }
  return { ok: true, handled: handled === null ? null : { at: handled.at.toISOString(), by: handled.by } }
}
