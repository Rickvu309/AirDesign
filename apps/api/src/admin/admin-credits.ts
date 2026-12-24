import type { AdminCreditAnswer, AdminCreditAsk, AdminFeedbackAsk } from "@airdesign/catalog"

import type { Sql } from "../platform/pool.js"
import { addCredits, adminCredits, takeBackCredits } from "../usage/credit-grants.js"
import { handleFeedback } from "./admin-feedback.js"
import { isAdmin, type AdminDesk } from "./admin-data.js"
import { adminReads } from "./admin-services.js"

export async function changeCredits(
  session: Sql,
  desk: AdminDesk | undefined,
  viewer: string | undefined,
  ask: AdminCreditAsk,
  agent: boolean,
): Promise<AdminCreditAnswer | "not-found"> {
  if (!isAdmin(desk, viewer) || viewer === undefined) return "not-found"
  const email = ask.email.toLowerCase()
  const given = { email, by: viewer.toLowerCase(), agent, once: ask.once, now: desk.now() }
  const done =
    "entry" in ask
      ? await takeBackCredits(session, { ...given, entry: ask.entry })
      : await addCredits(session, { ...given, cents: ask.cents, note: ask.note })
  if (!done.ok) return done.refusal === "person" ? "not-found" : { ok: false, refusal: done.refusal }
  return { ok: true, ...(await adminCredits(session, email)) }
}

export function adminAgent(deps: { readonly session: Sql; readonly deck: Sql }, desk: AdminDesk | undefined) {
  const reads = adminReads(deps, desk)
  return (email: string) => {
    const admin = reads(email)
    if (admin === undefined || desk === undefined) return undefined
    return {
      admin,
      adminCredits: (ask: AdminCreditAsk) => changeCredits(deps.session, desk, email, ask, true),
      adminFeedback: (ask: AdminFeedbackAsk) => handleFeedback(deps.session, desk.now(), email, ask, true),
    }
  }
}
