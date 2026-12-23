import { adminCreditFields, readAdminCreditAsk } from "@airdesign/catalog"

import { refused } from "../answer.js"
import { defineAccountOperation } from "../operation.js"

const notes = {
  person: "No account has that email. Read view people for the emails.",
  entry: "That id is not an added entry of this person's. Read their creditHistory with view person.",
  spent: "Nothing of that addition is left to take back: the person spent it, or it was taken back already.",
} as const

export const credits = defineAccountOperation({
  name: "credits",
  fields: adminCreditFields,
  deck: "optional",
  needs: "admin",
  guide: "admin",
  example: 'credits({ email: "ana@example.com", add: 500, note: "Thanks for the feedback" })',
  run: async (at, fields) => {
    const read = readAdminCreditAsk(fields)
    if (!read.ok) {
      const { ok: _ok, refusal, ...detail } = read
      return at.refuse(refused(refusal, detail))
    }
    if (at.host.adminCredits === undefined) return at.refuse(refused("store"))
    const answer = await at.host.adminCredits({ ...read.ask, once: at.once })
    if (answer === "not-found") return at.refuse(refused("field", { field: "email", note: notes.person }))
    if (answer.ok) return { credits: answer.credits, creditHistory: answer.creditHistory }
    if (answer.refusal === "entry" || answer.refusal === "spent")
      return at.refuse(refused("field", { field: "takeBack", note: notes[answer.refusal] }))
    return at.refuse(refused("field", { field: answer.refusal === "cents" ? "add" : "note" }))
  },
})
