import { shareAskFields } from "@airdesign/catalog"

import { defineAccountOperation } from "../operation.js"
import { sharedBy } from "../share-ops.js"

export const templateAccess = defineAccountOperation({
  name: "templateAccess",
  fields: shareAskFields.templateAccess,
  deck: "optional",
  guide: "execute",
  example: 'templateAccess({ template: templates({ scope: "mine" })[0].id, visibility: "restricted" })',
  run: (at, fields) => sharedBy(at, "templateAccess", fields),
})
