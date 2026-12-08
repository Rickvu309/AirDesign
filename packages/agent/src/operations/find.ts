import { bytesOf } from "@airdesign/doom"
import { closeOf, findKinds, type FindKind, hitsOf } from "@airdesign/taste"

import { told } from "../answer.js"
import { foundBytes, foundShown } from "../budget.js"
import { defineOperation } from "../operation.js"

const isKind = (kind: unknown): kind is FindKind => (findKinds as readonly unknown[]).includes(kind)

const kitNext = 'Read airdesign_read_skill({ name: "kit" }) to choose a block by the slide\'s job.'

const weakNext = `No hit covers half your words. ${kitNext}`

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
    const hits = hitsOf(query, kind)
    if (hits.length === 0) return { found: [], more: 0, next: kitNext }
    const weak = closeOf(hits) === 0
    const room = foundBytes - (weak ? bytesOf(JSON.stringify(weakNext)) : 0)
    const shown: (typeof hits)[number][] = []
    for (const hit of hits.slice(0, foundShown)) {
      if (bytesOf(JSON.stringify([...shown, hit].map(({ unit }) => unit))) > room) break
      shown.push(hit)
    }
    const found = shown.map(({ unit }) => unit)
    const more = hits.length - shown.length
    return weak ? { found, close: 0, more, next: weakNext } : { found, close: closeOf(shown), more }
  },
})
