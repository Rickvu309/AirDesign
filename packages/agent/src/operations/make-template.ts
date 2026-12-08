import { shareAskFields } from "@airdesign/catalog"

import { defineAccountOperation } from "../operation.js"
import { sharedBy } from "../share-ops.js"

export const makeTemplate = defineAccountOperation({
  name: "makeTemplate",
  fields: shareAskFields.makeTemplate,
  deck: "optional",
  guide: "execute",
  example: "makeTemplate({})",
  run: (at, fields) => sharedBy(at, "makeTemplate", fields),
})
