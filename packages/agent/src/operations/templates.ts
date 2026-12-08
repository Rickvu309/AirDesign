import { readTemplatesAsk } from "@airdesign/catalog"

import { defineAccountOperation } from "../operation.js"
import { runTemplateOp } from "../template-ops.js"

export const templates = defineAccountOperation({
  name: "templates",
  fields: Object.keys(readTemplatesAsk.input.shape),
  deck: "optional",
  guide: "execute",
  example: 'templates({ scope: "community" })',
  run: async (at, fields) => {
    const found = await runTemplateOp(at.host, "templates", fields)
    return found.ok ? found.value : at.refuse(found.answer)
  },
})
