import * as z from "zod/v4"
import { adminDefaultPeriod, adminPeriods, type AdminPeriod } from "./admin-period.js"
import { emailInput, fieldRefusal, fieldRefusalOf, readInput } from "./wire.js"

const adminViews = [
  "overview",
  "people",
  "person",
  "waitlist",
  "feedback",
  "aira",
  "agents",
  "health",
  "storage",
  "changes",
] as const

const agentForms = {
  view: adminViews.join(", "),
  email: "The email of one person, with view person only.",
  days: `${adminPeriods.join(", ")}, with view overview, aira or agents only. ${String(adminDefaultPeriod)} is the default.`,
  hideTeam: "true, the default, leaves the team out; false counts them too. View storage always counts everyone.",
} as const

function agentReader() {
  const agentAsk = z.strictObject({
    view: z.enum(adminViews),
    email: emailInput.exactOptional(),
    days: z.literal(adminPeriods).exactOptional(),
    hideTeam: z.boolean().exactOptional(),
  })
  return readInput(agentAsk, fieldRefusalOf(agentForms))
}

let agentRead: ReturnType<typeof agentReader> | undefined

function readAgentInput(raw: unknown) {
  agentRead ??= agentReader()
  return agentRead(raw)
}

export const adminAskFields = ["view", "email", "days", "hideTeam"]

export type AdminAgentAsk =
  | { readonly view: "overview" | "aira" | "agents"; readonly days: AdminPeriod; readonly hideTeam: boolean }
  | { readonly view: "people"; readonly hideTeam: boolean }
  | { readonly view: "waitlist"; readonly hideTeam: boolean }
  | { readonly view: "feedback"; readonly hideTeam: boolean }
  | { readonly view: "health"; readonly hideTeam: boolean }
  | { readonly view: "storage"; readonly hideTeam: boolean }
  | { readonly view: "changes"; readonly hideTeam: boolean }
  | { readonly view: "person"; readonly email: string; readonly hideTeam: boolean }

export function readAdminAgentAsk(raw: unknown) {
  const read = readAgentInput(raw === undefined ? {} : raw)
  if (!read.ok) return read
  const hideTeam = read.hideTeam ?? true
  const email = { ...fieldRefusal, field: "email", form: agentForms.email }
  if (read.view !== "person" && read.email !== undefined) return { ...email, fault: "form" as const }
  if (read.view === "overview" || read.view === "aira" || read.view === "agents")
    return { ok: true as const, ask: { view: read.view, days: read.days ?? adminDefaultPeriod, hideTeam } }
  if (read.days !== undefined) return { ...fieldRefusal, field: "days", form: agentForms.days, fault: "form" as const }
  if (read.view !== "person") return { ok: true as const, ask: { view: read.view, hideTeam } }
  return read.email === undefined
    ? { ...email, fault: "missing" as const }
    : { ok: true as const, ask: { view: read.view, email: read.email, hideTeam } }
}
