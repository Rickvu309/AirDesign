import { shareAskFields } from "@airdesign/catalog"

import { defineAccountOperation } from "../operation.js"
import { sharedBy } from "../share-ops.js"

export const people = defineAccountOperation({
  name: "people",
  fields: shareAskFields.people,
  deck: "optional",
  guide: "execute",
  example: "people({})",
  run: (at, fields) => sharedBy(at, "people", fields),
})
