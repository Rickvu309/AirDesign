import * as z from "zod/v4"

import { offeredProducts } from "./products.js"
import { templateScopes } from "./share-wire.js"
import { deckPattern, fieldRefusalOf, readInput } from "./wire.js"

const agentTemplateScopes = [...templateScopes, "all"] as const
export const agentTemplateLimits = { query: 80, page: 20, shown: 10, outline: 40 } as const

export type AgentTemplateScope = (typeof agentTemplateScopes)[number]

const forms = {
  query: `Words to find in a template's name, description or tags, 1 to ${String(agentTemplateLimits.query)} characters.`,
  scope: agentTemplateScopes.join(", "),
  product: offeredProducts.join(", "),
  limit: `A whole number from 1 to ${String(agentTemplateLimits.page)}.`,
  id: "A template id that templates() answered or a /t/<id> link named.",
} as const

const fieldOf = fieldRefusalOf(forms)

export const templateIdInput = z.string().regex(deckPattern)

export const readTemplatesAsk = readInput(
  z.strictObject({
    query: z.string().trim().min(1).max(agentTemplateLimits.query).exactOptional(),
    scope: z.enum(agentTemplateScopes).exactOptional(),
    product: z.enum(offeredProducts).exactOptional(),
    limit: z.number().int().min(1).max(agentTemplateLimits.page).exactOptional(),
  }),
  fieldOf,
)

export const readTemplateAsk = readInput(z.strictObject({ id: templateIdInput }), fieldOf)
