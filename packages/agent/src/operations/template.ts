import { readTemplateAsk } from "@airdesign/catalog"

import { defineAccountOperation } from "../operation.js"
import { runTemplateOp } from "../template-ops.js"

export const template = defineAccountOperation({
  name: "template",
  fields: Object.keys(readTemplateAsk.input.shape),
  deck: "optional",
  guide: "execute",
  example: "template({ id: templates({})[0].id })",
  run: async (at, fields) => {
    const found = await runTemplateOp(at.host, "template", fields)
    return found.ok ? found.value : at.refuse(found.answer)
  },
})
