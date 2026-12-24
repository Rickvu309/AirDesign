import { adminFeedbackFields, readAdminFeedbackAsk } from "@airdesign/catalog"

import { refused } from "../answer.js"
import { defineAccountOperation } from "../operation.js"

const gone = "No feedback has that id. Read view feedback for the ids."

export const handleFeedback = defineAccountOperation({
  name: "handleFeedback",
  fields: adminFeedbackFields,
  deck: "optional",
  needs: "admin",
  guide: "admin",
  example: 'handleFeedback({ id: "3f1c2a8e-5b8c-4b51-a4e1-2f1d0e9b7c11" })',
  run: async (at, fields) => {
    const read = readAdminFeedbackAsk(fields)
    if (!read.ok) {
      const { ok: _ok, refusal, ...detail } = read
      return at.refuse(refused(refusal, detail))
    }
    if (at.host.adminFeedback === undefined) return at.refuse(refused("store"))
    const answer = await at.host.adminFeedback({ ...read.ask, once: at.once })
    return answer.ok ? { handled: answer.handled } : at.refuse(refused("field", { field: "id", note: gone }))
  },
})
