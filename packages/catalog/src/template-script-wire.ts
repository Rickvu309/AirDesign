import * as z from "zod/v4"

import { templateScopes } from "./share-wire.js"
import { deckPattern, fieldRefusal, readInput, recordOf } from "./wire.js"

export const agentTemplateScopes = [...templateScopes, "all"] as const
export const agentTemplateLimits = { query: 80, page: 20, shown: 10, outline: 40 } as const

export type AgentTemplateScope = (typeof agentTemplateScopes)[number]

const forms = {
  query: `Words to find in a template's name, description or tags, 1 to ${String(agentTemplateLimits.query)} characters.`,
  scope: agentTemplateScopes.join(", "),
  limit: `A whole number from 1 to ${String(agentTemplateLimits.page)}.`,
  id: "A template id that templates() answered or a /t/<id> link named.",
} as const

type Field = keyof typeof forms

function fieldOf(issues: readonly z.core.$ZodIssue[], raw: unknown) {
  const extra = issues.find((issue) => issue.code === "unrecognized_keys")
  if (extra !== undefined && extra.code === "unrecognized_keys")
    return { ...fieldRefusal, field: String(extra.keys[0]), fault: "unknown" as const }
  const field = issues.find((issue) => issue.path.length > 0)?.path[0]
  if (typeof field !== "string" || !Object.hasOwn(forms, field)) return fieldRefusal
  const fault = Object.hasOwn(recordOf(raw) ?? {}, field) ? ("form" as const) : ("missing" as const)
  return { ...fieldRefusal, field, fault, form: forms[field as Field] }
}

export const templateIdInput = z.string().regex(deckPattern)

export const readTemplatesAsk = readInput(
  z.strictObject({
    query: z.string().trim().min(1).max(agentTemplateLimits.query).exactOptional(),
    scope: z.enum(agentTemplateScopes).exactOptional(),
    limit: z.number().int().min(1).max(agentTemplateLimits.page).exactOptional(),
  }),
  fieldOf,
)

export const readTemplateAsk = readInput(z.strictObject({ id: templateIdInput }), fieldOf)
