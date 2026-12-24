import * as z from "zod/v4"
import { emailInput, fieldRefusal, fieldRefusalOf, readInput } from "./wire.js"

const adminViews = ["overview", "people", "person", "health"] as const

const agentForms = {
  view: adminViews.join(", "),
  email: "The email of one person, with view person only.",
  hideTeam: "true, the default, leaves the team out; false counts them too.",
} as const

function agentReader() {
  const agentAsk = z.strictObject({
    view: z.enum(adminViews),
    email: emailInput.exactOptional(),
    hideTeam: z.boolean().exactOptional(),
  })
  return readInput(agentAsk, fieldRefusalOf(agentForms))
}

let agentRead: ReturnType<typeof agentReader> | undefined

function readAgentInput(raw: unknown) {
  agentRead ??= agentReader()
  return agentRead(raw)
}

export const adminAskFields = ["view", "email", "hideTeam"]

export type AdminAgentAsk =
  | { readonly view: "overview" | "people" | "health"; readonly hideTeam: boolean }
  | { readonly view: "person"; readonly email: string; readonly hideTeam: boolean }

export function readAdminAgentAsk(raw: unknown) {
  const read = readAgentInput(raw === undefined ? {} : raw)
  if (!read.ok) return read
  const hideTeam = read.hideTeam ?? true
  const email = { ...fieldRefusal, field: "email", form: agentForms.email }
  if (read.view !== "person")
    return read.email === undefined
      ? { ok: true as const, ask: { view: read.view, hideTeam } }
      : { ...email, fault: "form" as const }
  return read.email === undefined
    ? { ...email, fault: "missing" as const }
    : { ok: true as const, ask: { view: read.view, email: read.email, hideTeam } }
}
