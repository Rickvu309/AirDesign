import { shareAskFields } from "@airdesign/catalog"

import { defineAccountOperation } from "../operation.js"
import { sharedBy } from "../share-ops.js"

export const shareLink = defineAccountOperation({
  name: "shareLink",
  fields: shareAskFields.shareLink,
  deck: "optional",
  guide: "execute",
  example: 'shareLink({ access: "restricted", role: "can-view" })',
  run: (at, fields) => sharedBy(at, "shareLink", fields),
})
