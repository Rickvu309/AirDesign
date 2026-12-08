import { shareAskFields } from "@airdesign/catalog"

import { defineAccountOperation } from "../operation.js"
import { sharedBy } from "../share-ops.js"

export const share = defineAccountOperation({
  name: "share",
  fields: shareAskFields.share,
  deck: "optional",
  guide: "execute",
  example: 'share({ email: "ana@example.com", role: "can-view" })',
  run: (at, fields) => sharedBy(at, "share", fields),
})
