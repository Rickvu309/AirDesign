import type { Product } from "@airdesign/doom"
import { findKinds, type FindKind, guideCall, hitsOf, shownOf, weakOf } from "@airdesign/taste"

import { told } from "../answer.js"
import { foundShown, mostAsked } from "../budget.js"
import { defineOperation, limitOf } from "../operation.js"

const isKind = (kind: unknown): kind is FindKind => (findKinds as readonly unknown[]).includes(kind)

const kitNext = (product: Product) => `Read ${guideCall("kit", product)} to choose a block by the slide's job.`

function otherKind(kind: unknown): string {
  if (kind === "template") return "Templates are decks and pages people published: templates({ query }) finds them."
  return `kind is ${findKinds.join(", ")}, or leave it out to search them all.`
}

export const find = defineOperation({
  name: "find",
  readsNoDeck: true,
  fields: ["query", "kind", "limit"],
  guide: "kit",
  example: 'find({ query: "funnel with stages" })',
  run: (at, { query, kind, limit }) => {
    if (typeof query !== "string")
      return at.refuse(
        told(false, {
          ok: false,
          refusal: "field",
          field: "query",
          note: 'field query. Give the words to look for, such as "funnel with stages".',
        }),
      )
    const shown = limitOf(at, limit, mostAsked.foundShown) ?? foundShown
    if (kind !== undefined && !isKind(kind)) return { found: [], more: 0, next: otherKind(kind) }
    const hits = hitsOf(query, at.product, kind)
    if (hits.length === 0) return { found: [], more: 0, next: kitNext(at.product) }
    const found = shownOf(hits, shown).map(({ unit }) => unit)
    const more = hits.length - found.length
    return weakOf(hits)
      ? {
          found,
          more,
          next: `No hit covers half your words. ${kitNext(at.product)}`,
        }
      : { found, more }
  },
})
