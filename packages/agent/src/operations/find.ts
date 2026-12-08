import { bytesOf } from "@airdesign/doom"
import { findKinds, type FindKind, findUnits } from "@airdesign/taste"

import { told } from "../answer.js"
import { foundBytes, foundShown } from "../budget.js"
import { defineOperation } from "../operation.js"

const isKind = (kind: unknown): kind is FindKind => (findKinds as readonly unknown[]).includes(kind)

const kitNext = 'Read airdesign_read_skill({ name: "kit" }) to choose a block by the slide\'s job.'

function otherKind(kind: unknown): string {
  if (kind === "template") return "Templates are decks people published: templates({ query }) finds them."
  return `kind is ${findKinds.join(", ")}, or leave it out to search them all.`
}

export const find = defineOperation({
  name: "find",
  fields: ["query", "kind"],
  guide: "kit",
  example: 'find({ query: "funnel with stages" })',
  run: (at, { query, kind }) => {
    if (typeof query !== "string")
      return at.refuse(
        told(false, {
          ok: false,
          refusal: "field",
          field: "query",
          note: 'field query. Give the words to look for, such as "funnel with stages".',
        }),
      )
    if (kind !== undefined && !isKind(kind)) return { found: [], more: 0, next: otherKind(kind) }
    const units = findUnits(query, kind)
    if (units.length === 0) return { found: [], more: 0, next: kitNext }
    const found = []
    let bytes = 0
    for (const unit of units.slice(0, foundShown)) {
      bytes += bytesOf(JSON.stringify(unit))
      if (bytes > foundBytes) break
      found.push(unit)
    }
    return { found, more: units.length - found.length }
  },
})
