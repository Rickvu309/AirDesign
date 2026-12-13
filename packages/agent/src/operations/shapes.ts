import { shapes as found } from "@airdesign/taste"

import { told } from "../answer.js"
import { listed } from "../icon-names.js"
import { defineOperation } from "../operation.js"

const shapesShown = 12

const refusal = (field: string, note: string) =>
  told(false, { ok: false, refusal: "field", field, note: "field " + field + ". " + note })

export const shapes = defineOperation({
  name: "shapes",
  readsNoDeck: true,
  guide: "manga",
  fields: ["query", "category"],
  example: 'shapes({ query: "sweat", category: "marks" })',
  run: (at, { query, category }) => {
    const categories = [...new Set(found("", undefined, Infinity).map((each) => each.category))]
    if (typeof query !== "string")
      return at.refuse(refusal("query", 'Give the words to look for, such as "tree" or "eye".'))
    if (category !== undefined && (typeof category !== "string" || !categories.includes(category)))
      return at.refuse(refusal("category", String(category) + " is no category. Name " + listed(categories) + "."))
    return found(query, category as string | undefined, shapesShown)
  },
})
