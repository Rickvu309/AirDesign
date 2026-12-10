import { shareAskFields } from "@airdesign/catalog"

import { defineAccountOperation } from "../operation.js"
import { sharedBy } from "../share-ops.js"

export const presentLink = defineAccountOperation({
  name: "presentLink",
  fields: shareAskFields.presentLink,
  deck: "optional",
  guide: "execute",
  example: "presentLink({ on: false })",
  run: (at, fields) => sharedBy(at, "presentLink", fields),
})
