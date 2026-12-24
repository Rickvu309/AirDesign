import * as z from "zod/v4"
import { feedbackId } from "./admin-feedback.js"
import { fieldRefusalOf, readInput } from "./wire.js"

const agentForms = {
  id: "The id of one piece of feedback, from view feedback.",
  handled: "true, the default, marks it handled; false opens it again.",
} as const

const agentReader = () =>
  readInput(z.strictObject({ id: feedbackId(), handled: z.boolean().exactOptional() }), fieldRefusalOf(agentForms))

let agentRead: ReturnType<typeof agentReader> | undefined

export const adminFeedbackFields = ["id", "handled"]

export type AdminFeedbackAsk = { readonly id: string; readonly handled: boolean; readonly once: string }

export function readAdminFeedbackAsk(raw: unknown) {
  agentRead ??= agentReader()
  const read = agentRead(raw === undefined ? {} : raw)
  return read.ok ? { ok: true as const, ask: { id: read.id, handled: read.handled ?? true } } : read
}
