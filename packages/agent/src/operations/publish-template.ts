import { shareAskFields } from "@airdesign/catalog"

import { defineAccountOperation } from "../operation.js"
import { sharedBy } from "../share-ops.js"

export const publishTemplate = defineAccountOperation({
  name: "publishTemplate",
  fields: shareAskFields.publishTemplate,
  deck: "optional",
  guide: "execute",
  example: 'publishTemplate({ template: templates({ scope: "mine" })[0].id, name: "Board review" })',
  run: (at, fields) => sharedBy(at, "publishTemplate", fields),
})
