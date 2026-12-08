import { shareAskFields } from "@airdesign/catalog"

import { defineAccountOperation } from "../operation.js"
import { sharedBy } from "../share-ops.js"

export const unshare = defineAccountOperation({
  name: "unshare",
  fields: shareAskFields.unshare,
  deck: "optional",
  guide: "execute",
  example: 'unshare({ email: "ana@example.com" })',
  run: (at, fields) => sharedBy(at, "unshare", fields),
})
