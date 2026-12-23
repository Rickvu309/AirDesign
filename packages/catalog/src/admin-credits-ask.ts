import * as z from "zod/v4"
import { mostAddedCents, noteLength } from "./credits-routes.js"
import { storableText } from "./storable-text.js"
import { emailInput, fieldRefusal, fieldRefusalOf, readInput } from "./wire.js"

const agentForms = {
  email: "The email of one person.",
  add: `Whole cents to add, 1 to ${String(mostAddedCents)}. Send add or takeBack, not both.`,
  note: `Why, in at most ${String(noteLength)} characters, with add only. The person reads it.`,
  takeBack: "The id of an added entry in the person's creditHistory. Send add or takeBack, not both.",
} as const

function agentReader() {
  const agentAsk = z.strictObject({
    email: emailInput,
    add: z.number().int().min(1).max(mostAddedCents).exactOptional(),
    note: z.string().max(noteLength).refine(storableText).exactOptional(),
    takeBack: z
      .string()
      .regex(/^[0-9]{1,18}$/)
      .exactOptional(),
  })
  return readInput(agentAsk, fieldRefusalOf(agentForms))
}

let agentRead: ReturnType<typeof agentReader> | undefined

export const adminCreditFields = ["email", "add", "note", "takeBack"]

export type AdminCreditAsk =
  | { readonly email: string; readonly cents: number; readonly note?: string; readonly once: string }
  | { readonly email: string; readonly entry: string; readonly once: string }

export function readAdminCreditAsk(raw: unknown) {
  agentRead ??= agentReader()
  const read = agentRead(raw === undefined ? {} : raw)
  if (!read.ok) return read
  const refusal = (field: string, fault: "missing" | "form") => ({
    ...fieldRefusal,
    field,
    fault,
    form: agentForms[field as keyof typeof agentForms],
  })
  if (read.takeBack !== undefined) {
    if (read.add !== undefined) return refusal("add", "form")
    if (read.note !== undefined) return refusal("note", "form")
    return { ok: true as const, ask: { email: read.email, entry: read.takeBack } }
  }
  if (read.add === undefined) return refusal("add", "missing")
  const note = read.note === undefined ? {} : { note: read.note }
  return { ok: true as const, ask: { email: read.email, cents: read.add, ...note } }
}
